package com.ragpeat.web;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.util.Locale;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * La página llama a POST /api/visit al cargarse: así contamos visitantes aunque no pregunten nada.
 * Anónimo: se guarda la huella diaria (ver VisitorHasher) y el país, nunca la IP.
 */
@RestController
public class VisitController {

    private final JdbcClient jdbc;
    private final ClientInfo clientInfo;
    /**
     * Cada User-Agent distinto da una huella distinta: sin límite, un script podría llenar la tabla
     * cambiando esa cabecera en cada petición. 30 por IP y hora sobra para cualquier persona real.
     * Es un limitador propio, aparte del de preguntas, para que las visitas no gasten el cupo del chat.
     */
    private final RateLimiter limiter = new RateLimiter(30, Duration.ofHours(1), 100_000, Clock.systemUTC());
    private final RateLimiter actionLimiter = new RateLimiter(120, Duration.ofHours(1), 100_000, Clock.systemUTC());

    private final GeoLocator geo;

    public VisitController(JdbcClient jdbc, ClientInfo clientInfo, GeoLocator geo) {
        this.jdbc = jdbc;
        this.clientInfo = clientInfo;
        this.geo = geo;
    }

    /**
     * referrer: la página de la que viene el visitante (document.referrer), o vacío si llega directo.
     * ref: la marca de un enlace nuestro (peatying.com/en?ref=reddit). Si viene, manda sobre el referrer:
     * las apps (Reddit, WhatsApp...) no dicen de dónde viene la visita, pero el enlace sí.
     * utm: la marca que añaden otros al enlazarnos (ChatGPT pone utm_source=chatgpt.com). Por lo mismo, va antes del referrer.
     * page: la ruta de la página abierta (solo la ruta), para saber si se usa el chat, la guía de compra o los temas.
     */
    record VisitRequest(String referrer, String ref, String utm, String page) {
        VisitRequest(String referrer, String ref, String utm) {
            this(referrer, ref, utm, null);
        }
    }

    @PostMapping("/api/visit")
    public ResponseEntity<Void> visit(@RequestBody(required = false) VisitRequest request, HttpServletRequest http) {
        if (!limiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.noContent().build(); // no contamos, pero tampoco damos pistas
        }
        // El país; la IP se usa aquí y no se guarda.
        String country = geo.country(clientInfo.ip(http));
        // Una fila por visitante y día: el origen y el país son los del primer golpe; las banderas de secciones vistas se acumulan.
        String section = sectionOf(request == null ? null : request.page());
        jdbc.sql("""
                INSERT INTO page_views (day, visitor_hash, referrer, country, entry_section, saw_chat, saw_shop, saw_topics, device, scanner_opened)
                VALUES (CURRENT_DATE, :visitor, :referrer, :country, :section, :chat, :shop, :topics, :device,
                        false)
                ON CONFLICT (day, visitor_hash) DO UPDATE SET
                    scanner_opened = COALESCE(page_views.scanner_opened, EXCLUDED.scanner_opened),
                    entry_section = COALESCE(page_views.entry_section, EXCLUDED.entry_section),
                    device        = COALESCE(page_views.device, EXCLUDED.device),
                    saw_chat      = page_views.saw_chat   OR EXCLUDED.saw_chat,
                    saw_shop      = page_views.saw_shop   OR EXCLUDED.saw_shop,
                    saw_topics    = page_views.saw_topics OR EXCLUDED.saw_topics
                """)
                .param("visitor", clientInfo.visitorHash(http))
                .param("referrer", origin(request))
                .param("country", country)
                .param("section", section)
                .param("chat", section.equals("chat"))
                .param("shop", section.equals("productos"))
                .param("topics", section.equals("temas"))
                .param("device", device(http))
                .update();
        return ResponseEntity.noContent().build();
    }

    enum ShopEvent { used, opened, camera_failed, attempted, camera_useful, manual_useful, label_useful, unresolved, error, repeated }

    @PostMapping("/api/visit/shop-action")
    public ResponseEntity<Void> shopAction(@RequestParam(defaultValue = "used") ShopEvent event, HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();
        }
        if (!actionLimiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.noContent().build();
        }
        // Events can arrive out of order. A result implies both an attempt and an open.
        boolean attempted = switch (event) {
            case used, opened, camera_failed -> false;
            default -> true;
        };
        jdbc.sql("""
                INSERT INTO page_views (day, visitor_hash, country, entry_section, saw_shop, used_shop, device,
                    scanner_opened, scanner_camera_failed, scanner_attempted,
                    scanner_unresolved, scanner_error, scanner_repeated, scanner_camera_useful, scanner_manual_useful, scanner_label_useful)
                VALUES (CURRENT_DATE, :visitor, :country, 'productos', true, true, :device,
                    :opened, :failed, :attempted, :unresolved, :error, :repeated, :camera, :manual, :label)
                ON CONFLICT (day, visitor_hash) DO UPDATE SET saw_shop = true, used_shop = true,
                    scanner_opened = COALESCE(page_views.scanner_opened, false) OR EXCLUDED.scanner_opened,
                    scanner_camera_failed = page_views.scanner_camera_failed OR EXCLUDED.scanner_camera_failed,
                    scanner_attempted = page_views.scanner_attempted OR EXCLUDED.scanner_attempted,
                    scanner_camera_useful = page_views.scanner_camera_useful OR EXCLUDED.scanner_camera_useful,
                    scanner_manual_useful = page_views.scanner_manual_useful OR EXCLUDED.scanner_manual_useful,
                    scanner_label_useful = page_views.scanner_label_useful OR EXCLUDED.scanner_label_useful,
                    scanner_unresolved = page_views.scanner_unresolved OR EXCLUDED.scanner_unresolved,
                    scanner_error = page_views.scanner_error OR EXCLUDED.scanner_error,
                    scanner_repeated = page_views.scanner_repeated OR EXCLUDED.scanner_repeated,
                    device = COALESCE(page_views.device, EXCLUDED.device)
                """)
                .param("opened", event != ShopEvent.used)
                .param("failed", event == ShopEvent.camera_failed)
                .param("attempted", attempted)
                .param("camera", event == ShopEvent.camera_useful)
                .param("manual", event == ShopEvent.manual_useful)
                .param("label", event == ShopEvent.label_useful)
                .param("unresolved", event == ShopEvent.unresolved)
                .param("error", event == ShopEvent.error)
                .param("repeated", event == ShopEvent.repeated)
                .param("visitor", clientInfo.visitorHash(http))
                .param("country", geo.country(clientInfo.ip(http)))
                .param("device", device(http))
                .update();
        return ResponseEntity.noContent().build();
    }

    private static String device(HttpServletRequest http) {
        return deviceOf(http.getHeader("Sec-CH-UA-Mobile"), http.getHeader("User-Agent"));
    }

    /** Móvil u ordenador: lo dice el navegador (Sec-CH-UA-Mobile) o, si no lo envía (Safari, Firefox), se deduce del User-Agent. */
    static String deviceOf(String secChUaMobile, String userAgent) {
        if ("?1".equals(secChUaMobile)) {
            return "mobile";
        }
        if ("?0".equals(secChUaMobile)) {
            return "desktop";
        }
        return userAgent != null && userAgent.matches("(?is).*\\b(mobile|iphone|ipad|ipod|android|windows phone|iemobile|opera mini)\\b.*")
                ? "mobile" : "desktop";
    }

    /** A qué parte de la web pertenece una ruta: chat, guía de compra, temas u otra (about, privacidad...). */
    static String sectionOf(String page) {
        if (page == null || page.isBlank()) {
            return "other";
        }
        String path = page.strip().toLowerCase(Locale.ROOT);
        int cut = path.indexOf('?');
        if (cut >= 0) {
            path = path.substring(0, cut);
        }
        cut = path.indexOf('#');
        if (cut >= 0) {
            path = path.substring(0, cut);
        }
        if (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return switch (path) {
            case "/", "/index.html", "/en", "/en/index.html" -> "chat";
            case "/productos", "/productos.html", "/en/products", "/en/products.html" -> "productos";
            default -> path.startsWith("/temas") || path.startsWith("/en/topics") ? "temas" : "other";
        };
    }

    /** De dónde llega: la marca del enlace ("reddit", "chatgpt.com") si la hay; si no, el dominio de la página de origen. */
    static String origin(VisitRequest request) {
        if (request == null) {
            return null;
        }
        String ref = mark(request.ref());
        // Solo letras, números y guiones (en utm, también puntos) y corta: la pone quien enlaza, pero cualquiera puede cambiarla.
        if (ref.matches("[a-z0-9-]{1,30}")) {
            return ref;
        }
        String utm = mark(request.utm());
        if (utm.matches("[a-z0-9.-]{1,30}")) {
            return utm;
        }
        return referrerHost(request.referrer());
    }

    private static String mark(String value) {
        return value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
    }

    /**
     * Solo el dominio de la página de origen: "https://www.google.com/search?q=..." -> "google.com".
     * La dirección completa podría llevar datos personales (búsquedas, ids), así que no se guarda.
     * Vacío, inválido o nuestra propia web (navegar entre páginas de peatying) -> null = directo.
     */
    static String referrerHost(String referrer) {
        if (referrer == null || referrer.isBlank()) {
            return null;
        }
        try {
            String host = URI.create(referrer.strip()).getHost();
            if (host == null) {
                return null;
            }
            host = host.toLowerCase(Locale.ROOT).replaceFirst("^www\\.", "");
            if (host.equals("peatying.com") || host.endsWith(".peatying.com") || host.equals("localhost")) {
                return null;
            }
            return host.length() > 100 ? host.substring(0, 100) : host;
        } catch (IllegalArgumentException e) {
            return null;              // no es una URL válida
        }
    }
}
