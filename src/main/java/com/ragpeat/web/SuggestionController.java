package com.ragpeat.web;

import java.time.Clock;
import java.time.Duration;
import java.util.Optional;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * El buzón de sugerencias: POST /api/suggestions guarda un comentario sobre la web ("feedback") o la propuesta de un
 * producto para la guía de compra ("product"). Anónimo: nunca se guarda la IP, solo el país y el contacto que la
 * persona escriba por su cuenta.
 *
 * Contra el abuso, sin CAPTCHA ni fricción para las personas:
 *  - se rechazan los envíos desde otras webs (cabecera Sec-Fetch-Site: cross-site) con 403;
 *  - un campo trampa ("website", invisible para las personas) que los programas rellenan: 204 sin guardar nada;
 *  - solo los envíos válidos gastan cupo: 3 por IP y hora, 10 por IP y día y 50 al día en total (429 si se pasan);
 *  - con 300 sugerencias pendientes de revisar no se admiten más (429), para que nadie llene la base de datos.
 */
@RestController
public class SuggestionController {

    /** Lo que manda la página. "website" es el campo trampa. */
    record SuggestionRequest(String kind, String page, String message, String product, String store, String url,
                             String contact, String website) {}

    /** Los datos ya recortados y validados. */
    record Clean(String kind, String page, String message, String product, String store, String url, String contact) {}

    /** Tope de sugerencias pendientes de revisar: pasado, el buzón responde 429 hasta que se revisen. */
    static final long MAX_PENDING = 300;

    /** Dónde se guardan: la base de datos, o una lista en los tests. */
    interface Store {
        void save(Clean suggestion, String country);

        default long pendingCount() {
            return 0;
        }
    }

    /** El buzón en PostgreSQL. */
    private static final class JdbcStore implements Store {
        private final JdbcClient jdbc;

        JdbcStore(JdbcClient jdbc) {
            this.jdbc = jdbc;
        }

        @Override
        public void save(Clean suggestion, String country) {
            jdbc.sql("""
                    INSERT INTO suggestions (kind, page, message, product, store, url, contact, country)
                    VALUES (:kind, :page, :message, :product, :store, :url, :contact, :country)
                    """)
                    .param("kind", suggestion.kind())
                    .param("page", suggestion.page())
                    .param("message", suggestion.message())
                    .param("product", suggestion.product())
                    .param("store", suggestion.store())
                    .param("url", suggestion.url())
                    .param("contact", suggestion.contact())
                    .param("country", country)
                    .update();
        }

        @Override
        public long pendingCount() {
            return jdbc.sql("SELECT count(*) FROM suggestions WHERE status = 'pending'").query(Long.class).single();
        }
    }

    private final Store store;
    private final ClientInfo clientInfo;
    private final GeoLocator geo;
    private final RateLimiter limiter;

    // Con dos constructores, Spring no sabe cuál usar: @Autowired le indica este (el otro es para los tests).
    @Autowired
    public SuggestionController(JdbcClient jdbc, ClientInfo clientInfo, GeoLocator geo) {
        this(new JdbcStore(jdbc), clientInfo, geo, new RateLimiter(3, Duration.ofHours(1), 10, 50, Clock.systemUTC()));
    }

    SuggestionController(Store store, ClientInfo clientInfo, GeoLocator geo, RateLimiter limiter) {
        this.store = store;
        this.clientInfo = clientInfo;
        this.geo = geo;
        this.limiter = limiter;
    }

    @PostMapping("/api/suggestions")
    public ResponseEntity<Void> create(@RequestBody(required = false) SuggestionRequest request, HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();       // enviado desde otra web, no desde la nuestra
        }
        if (request == null) {
            return ResponseEntity.badRequest().build();
        }
        if (request.website() != null && !request.website().isBlank()) {
            return ResponseEntity.noContent().build();       // trampa: no damos pistas ni guardamos nada
        }
        Optional<Clean> clean = validate(request);           // antes del límite: lo inválido no gasta cupo
        if (clean.isEmpty()) {
            return ResponseEntity.badRequest().build();
        }
        if (!limiter.tryAcquire(clientInfo.ip(http))) {      // en memoria: una IP bloqueada no llega a la base de datos
            return ResponseEntity.status(429).build();
        }
        if (store.pendingCount() >= MAX_PENDING) {
            return ResponseEntity.status(429).build();
        }
        store.save(clean.get(), geo.country(clientInfo.ip(http)));
        return ResponseEntity.status(201).build();
    }

    /** Recorta los textos (vacío = null) y comprueba las reglas de cada tipo; vacío si algo no vale. */
    static Optional<Clean> validate(SuggestionRequest r) {
        String kind = clean(r.kind());
        String message = clean(r.message());
        String product = clean(r.product());
        String store = clean(r.store());
        String url = clean(r.url());
        String contact = clean(r.contact());
        String page = clean(r.page());
        if (!"feedback".equals(kind) && !"product".equals(kind)) {
            return Optional.empty();
        }
        if (tooLong(contact, 150) || tooLong(page, 80) || tooLong(message, 2000)) {
            return Optional.empty();
        }
        if ("feedback".equals(kind)) {
            if (message == null || message.length() < 3) {
                return Optional.empty();
            }
        } else {
            if (product == null || product.length() < 2 || product.length() > 200 || tooLong(store, 100)) {
                return Optional.empty();
            }
            if (url != null && (url.length() > 500 || !(url.startsWith("https://") || url.startsWith("http://")))) {
                return Optional.empty();
            }
            if (message == null) {
                message = "";
            }
        }
        return Optional.of(new Clean(kind, page, message, product, store, url, contact));
    }

    private static boolean tooLong(String value, int max) {
        return value != null && value.length() > max;
    }

    private static String clean(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.strip();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
