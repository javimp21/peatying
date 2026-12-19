package com.ragpeat.web;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.WebUtils;

/**
 * Los datos del panel privado (peatying.com/panel): métricas y conversaciones completas.
 *
 * Protegido con una clave secreta (admin.token, que deploy.sh lee de Parameter Store). La página la manda una vez, en
 * la cabecera "Authorization: Bearer ...", a POST /api/admin/session, y recibe una sesión en una cookie HttpOnly (ver
 * AdminSessions): la clave no se queda en el navegador y ningún JavaScript puede leer la sesión.
 * Sin clave configurada, estas direcciones no existen (404).
 * Un límite de intentos fallidos por IP impide probar claves a lo loco.
 */
@RestController
public class AdminController {

    static final String SESSION_COOKIE = "rp_admin";

    private final JdbcClient jdbc;
    private final ClientInfo clientInfo;
    private final byte[] token;
    private final RateLimiter failures = new RateLimiter(10, Duration.ofHours(1), Integer.MAX_VALUE, Integer.MAX_VALUE, Clock.systemUTC());
    private final AdminSessions sessions = new AdminSessions(Clock.systemUTC());

    public AdminController(JdbcClient jdbc, ClientInfo clientInfo, @Value("${admin.token:}") String token) {
        this.jdbc = jdbc;
        this.clientInfo = clientInfo;
        this.token = token.getBytes(StandardCharsets.UTF_8);
    }

    private boolean disabled() {
        return token.length < 20;
    }

    /** null si la clave de la cabecera es buena; si no, la respuesta de error que hay que devolver. */
    private ResponseEntity<?> wrongKey(HttpServletRequest http) {
        String ip = clientInfo.ip(http);
        // Antes de comparar: pasado el límite no se mira la clave, o se podría seguir probando sin freno.
        if (failures.atLimit(ip)) {
            return ResponseEntity.status(429).build();
        }
        String header = http.getHeader("Authorization");
        byte[] given = (header != null && header.startsWith("Bearer ") ? header.substring(7) : "")
                .getBytes(StandardCharsets.UTF_8);
        // isEqual compara siempre todos los bytes: el tiempo de respuesta no da pistas de cuántos acertaste.
        if (MessageDigest.isEqual(given, token)) {
            return null;
        }
        failures.tryAcquire(ip);
        return ResponseEntity.status(401).build();
    }

    /** Entrar: si la clave es buena, abre una sesión y la deja en la cookie. */
    @PostMapping("/api/admin/session")
    public ResponseEntity<?> login(HttpServletRequest http) {
        if (disabled()) {
            return ResponseEntity.notFound().build();          // panel desactivado
        }
        ResponseEntity<?> no = wrongKey(http);
        if (no != null) {
            return no;
        }
        closeSession(http);                                    // la de antes de este navegador, si la había
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookie(sessions.open(), AdminSessions.LIFETIME).toString()).build();
    }

    /** Salir: la sesión deja de valer aunque alguien hubiera copiado la cookie. */
    @DeleteMapping("/api/admin/session")
    public ResponseEntity<?> logout(HttpServletRequest http) {
        if (disabled()) {
            return ResponseEntity.notFound().build();
        }
        closeSession(http);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString()).build();
    }

    private void closeSession(HttpServletRequest http) {
        Cookie cookie = WebUtils.getCookie(http, SESSION_COOKIE);
        if (cookie != null) {
            sessions.close(cookie.getValue());
        }
    }

    /**
     * HttpOnly: JavaScript no la ve. Secure: solo por HTTPS (los navegadores la aceptan también en http://localhost).
     * SameSite=Strict: otra web no puede hacer que el navegador la mande. Path: solo viaja a /api/admin.
     */
    static ResponseCookie cookie(String value, Duration maxAge) {
        return ResponseCookie.from(SESSION_COOKIE, value)
                .httpOnly(true).secure(true).sameSite("Strict").path("/api/admin").maxAge(maxAge).build();
    }

    /**
     * null si la petición trae una sesión abierta o la clave en la cabecera; si no, la respuesta de error.
     * La clave sigue valiendo para los scripts de revisión: ningún navegador la guarda, y otra web no puede añadirla.
     * Sin cookie ni cabecera no cuenta como intento fallido: es solo abrir la página sin haber entrado.
     */
    private ResponseEntity<?> denied(HttpServletRequest http) {
        if (disabled()) {
            return ResponseEntity.notFound().build();          // panel desactivado
        }
        Cookie cookie = WebUtils.getCookie(http, SESSION_COOKIE);
        if (cookie != null && sessions.isValid(cookie.getValue())) {
            return null;
        }
        return http.getHeader("Authorization") == null ? ResponseEntity.status(401).build() : wrongKey(http);
    }

    /** Las cifras: por día, de dónde llegan, de dónde son y totales. Sin nuestras conversaciones. */
    @GetMapping("/api/admin/summary")
    public ResponseEntity<?> summary(HttpServletRequest http) {
        ResponseEntity<?> no = denied(http);
        if (no != null) {
            return no;
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("visits", jdbc.sql("""
                SELECT v.day::text AS day, count(*) AS visitors,
                       (SELECT count(DISTINCT c.visitor_hash) FROM conversations c
                         WHERE (c.created_at AT TIME ZONE 'UTC')::date = v.day AND NOT c.internal
                           AND EXISTS (SELECT 1 FROM chat_messages m WHERE m.conversation_id = c.id AND m.role = 'assistant')) AS askers
                FROM page_views v
                GROUP BY v.day ORDER BY v.day
                """).query().listOfRows());
        List<Map<String, Object>> daily = jdbc.sql("""
                SELECT (c.created_at AT TIME ZONE 'UTC')::date::text AS day,
                       count(DISTINCT c.id) AS conversations,
                       count(*) FILTER (WHERE m.role = 'user') AS questions,
                       round(avg(m.latency_ms) / 1000.0, 1) AS seconds,
                       coalesce(sum(m.cache_read_tokens), 0) AS cache_read_tokens,
                       coalesce(sum(m.cache_write_tokens), 0) AS cache_write_tokens,
                       coalesce(sum(coalesce(m.answer_cost_usd,
                           (coalesce(m.input_tokens,0)*0.10 + coalesce(m.output_tokens,0)*0.50)/1000000)),0) AS cost
                FROM conversations c JOIN chat_messages m ON m.conversation_id = c.id
                WHERE NOT c.internal
                GROUP BY 1 ORDER BY 1
                """).query().listOfRows();
        result.put("daily", daily);
        result.put("referrers", jdbc.sql("""
                SELECT coalesce(referrer, 'directo') AS origin, count(*) AS visitors
                FROM page_views
                GROUP BY 1 ORDER BY 2 DESC LIMIT 100
                """).query().listOfRows());
        result.put("locations", jdbc.sql("""
                SELECT coalesce(country, 'Desconocido') AS country, count(*) AS visitors
                FROM page_views
                GROUP BY 1 ORDER BY 2 DESC LIMIT 250   -- todos los países (hay unos 200)
                """).query().listOfRows());
        result.put("aiBots", jdbc.sql("""
                SELECT bot, page, sum(hits) AS hits
                FROM ai_bot_hits
                GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 500
                """).query().listOfRows());
        result.put("votes", jdbc.sql("""
                SELECT count(*) FILTER (WHERE m.feedback = 1) AS up,
                       count(*) FILTER (WHERE m.feedback = -1) AS down,
                       count(*) FILTER (WHERE m.role = 'assistant') AS answers
                FROM chat_messages m JOIN conversations c ON c.id = m.conversation_id
                WHERE NOT c.internal
                """).query().singleRow());
        result.put("countryVotes", jdbc.sql(
                "SELECT country, votes FROM country_votes ORDER BY votes DESC, country ASC LIMIT 50").query().listOfRows());
        result.put("pendingSuggestions",
                jdbc.sql("SELECT count(*) FROM suggestions WHERE status = 'pending'").query(Long.class).single());
        result.put("devices", jdbc.sql("""
                SELECT device, count(*) AS visitors
                FROM page_views
                WHERE device IS NOT NULL
                GROUP BY device
                ORDER BY visitors DESC
                """).query().listOfRows());
        result.put("sectionFunnel", jdbc.sql("""
                WITH base AS (
                    SELECT v.day, v.visitor_hash, v.country, v.entry_section, v.device,
                           v.saw_chat, v.saw_shop, v.saw_topics, v.used_shop,
                           EXISTS (
                               SELECT 1 FROM conversations c
                               WHERE c.visitor_hash = v.visitor_hash
                                 AND (c.created_at AT TIME ZONE 'UTC')::date = v.day
                                 AND NOT c.internal
                                 AND EXISTS (SELECT 1 FROM chat_messages m WHERE m.conversation_id = c.id AND m.role = 'assistant')
                           ) AS asked
                    FROM page_views v
                    WHERE v.entry_section IS NOT NULL
                ),
                scoped AS (
                    SELECT 0 AS ord, 'Todos' AS scope, b.* FROM base b
                    UNION ALL
                    SELECT 1 AS ord, 'España' AS scope, b.* FROM base b WHERE b.country = 'España'
                    UNION ALL
                    SELECT 2 AS ord, 'Fuera de España' AS scope, b.* FROM base b WHERE b.country IS DISTINCT FROM 'España'
                )
                SELECT scope,
                       count(*) AS visitors,
                       count(*) FILTER (WHERE saw_chat) AS saw_chat,
                       count(*) FILTER (WHERE saw_shop) AS saw_shop,
                       count(*) FILTER (WHERE saw_topics) AS saw_topics,
                       count(*) FILTER (WHERE entry_section = 'chat') AS entry_chat,
                       count(*) FILTER (WHERE entry_section = 'productos') AS entry_shop,
                       count(*) FILTER (WHERE entry_section = 'chat' AND saw_shop) AS chat_to_shop,
                       count(*) FILTER (WHERE entry_section = 'productos' AND saw_chat) AS shop_to_chat,
                       count(*) FILTER (WHERE saw_chat AND asked) AS chat_asked,
                       count(*) FILTER (WHERE saw_shop AND used_shop) AS shop_used,
                       count(*) FILTER (WHERE device = 'mobile') AS mobile,
                       count(*) FILTER (WHERE device IS NOT NULL) AS with_device,
                       min(day)::text AS since
                FROM scoped
                GROUP BY ord, scope
                ORDER BY ord
                """).query().listOfRows());
        result.put("scannerFunnel", jdbc.sql("""
                SELECT day::text AS day, entry_section, device,
                       CASE WHEN referrer IN ('chatgpt.com','chatgpt','openai.com','chat.openai.com') THEN 'chatgpt'
                            WHEN referrer IN ('perplexity.ai','perplexity') THEN 'perplexity'
                            WHEN referrer IN ('claude.ai','claude') THEN 'claude'
                            WHEN referrer LIKE 'google.%' OR referrer = 'google' THEN 'google'
                            WHEN referrer IS NULL THEN 'direct'
                            ELSE 'other' END AS channel,
                       count(*) AS visitors, count(*) FILTER (WHERE saw_shop) AS guide_visitors,
                       count(*) FILTER (WHERE scanner_opened) AS opened,
                       count(*) FILTER (WHERE scanner_camera_failed) AS camera_failed,
                       count(*) FILTER (WHERE scanner_attempted) AS attempted,
                       count(*) FILTER (WHERE scanner_camera_useful OR scanner_manual_useful OR scanner_label_useful) AS useful,
                       count(*) FILTER (WHERE scanner_label_useful) AS label_useful,
                       count(*) FILTER (WHERE scanner_camera_useful) AS camera_useful,
                       count(*) FILTER (WHERE scanner_manual_useful) AS manual_useful,
                       count(*) FILTER (WHERE scanner_unresolved) AS unresolved,
                       count(*) FILTER (WHERE scanner_error) AS errors,
                       count(*) FILTER (WHERE scanner_repeated) AS repeated
                FROM page_views
                WHERE scanner_opened IS NOT NULL AND day >= (now() AT TIME ZONE 'UTC')::date - 29
                GROUP BY day, entry_section, device, channel ORDER BY day DESC
                """).query().listOfRows());
        result.put("scannerGaps", jdbc.sql("""
                SELECT code, max(product_name) AS product_name, count(*) AS attempts,
                       count(DISTINCT scanned_at::date) AS days
                FROM barcode_scans WHERE scanned_at >= now() - interval '30 days'
                GROUP BY code HAVING bool_and(verdict IN ('unknown','not_found'))
                ORDER BY days DESC, attempts DESC, code LIMIT 30
                """).query().listOfRows());
        result.put("scannerCleanCandidates", jdbc.sql("""
                SELECT code,
                       max(product_name) AS name,
                       max(brand) AS brand,
                       max(store) AS store,
                       max(country) AS country,
                       count(*) AS scans,
                       max(scanned_at) AS last_at
                FROM barcode_scans
                GROUP BY code
                HAVING (array_agg(verdict ORDER BY scanned_at DESC))[1] = 'clean_candidate'
                ORDER BY scans DESC, last_at DESC
                LIMIT 30
                """).query().listOfRows());
        result.put("voiceTranscriptionsTotal", jdbc.sql(
                "SELECT coalesce(sum(transcriptions), 0) FROM voice_usage").query(Long.class).single());
        result.put("voiceTranscriptionsLast30d", jdbc.sql(
                "SELECT coalesce(sum(transcriptions), 0) FROM voice_usage WHERE day >= (now() AT TIME ZONE 'UTC')::date - 29")
                .query(Long.class).single());
        result.put("barcodeScansTotal", jdbc.sql("SELECT count(*) FROM barcode_scans").query(Long.class).single());
        result.put("barcodeScansByVerdict", jdbc.sql(
                "SELECT verdict, count(*) AS scans FROM barcode_scans GROUP BY verdict ORDER BY scans DESC").query().listOfRows());
        result.put("barcodeScans", jdbc.sql("""
                SELECT code,
                       max(product_name) AS name,
                       max(brand) AS brand,
                       (array_agg(verdict ORDER BY scanned_at DESC))[1] AS verdict,
                       count(*) AS scans,
                       max(scanned_at) AS last_at
                FROM barcode_scans
                GROUP BY code
                ORDER BY scans DESC, last_at DESC
                LIMIT 50
                """).query().listOfRows());
        return ResponseEntity.ok(result);
    }

    /** Las sugerencias del buzón (comentarios y propuestas de productos): primero las pendientes, las más nuevas arriba. */
    @GetMapping("/api/admin/suggestions")
    public ResponseEntity<?> suggestions(HttpServletRequest http) {
        ResponseEntity<?> no = denied(http);
        if (no != null) {
            return no;
        }
        List<Map<String, Object>> rows = new ArrayList<>(jdbc.sql("""
                SELECT id, kind, page, message, product, store, url, contact, status, country, created_at AS at
                FROM suggestions
                ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END, created_at DESC
                LIMIT 200
                """).query().listOfRows());
        if (!rows.isEmpty()) {
            List<Long> ids = rows.stream().map(r -> ((Number) r.get("id")).longValue()).toList();
            Map<Long, List<Long>> photos = new LinkedHashMap<>();
            jdbc.sql("SELECT id, suggestion_id FROM suggestion_photos WHERE suggestion_id IN (:ids) ORDER BY id")
                    .param("ids", ids).query().listOfRows()
                    .forEach(r -> photos.computeIfAbsent(((Number) r.get("suggestion_id")).longValue(), k -> new ArrayList<>())
                            .add(((Number) r.get("id")).longValue()));
            rows = rows.stream().map(r -> {
                Map<String, Object> row = new LinkedHashMap<>(r);
                row.put("photoIds", photos.getOrDefault(((Number) r.get("id")).longValue(), List.of()));
                return row;
            }).toList();
        }
        return ResponseEntity.ok(rows);
    }

    /** Una foto adjunta a una propuesta (solo para quien tiene la sesión del panel). */
    @GetMapping("/api/admin/suggestions/{id}/photos/{photoId}")
    public ResponseEntity<?> suggestionPhoto(HttpServletRequest http, @PathVariable long id, @PathVariable long photoId) {
        ResponseEntity<?> no = denied(http);
        if (no != null) {
            return no;
        }
        List<Map<String, Object>> rows = jdbc.sql(
                "SELECT content_type, data FROM suggestion_photos WHERE id = :photoId AND suggestion_id = :id")
                .param("photoId", photoId).param("id", id).query().listOfRows();
        if (rows.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        String type = (String) rows.get(0).get("content_type");
        String ext = type.equals("image/png") ? "png" : type.equals("image/webp") ? "webp" : "jpg";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(type))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"sugerencia-" + id + "-" + photoId + "." + ext + "\"")
                .body((byte[]) rows.get(0).get("data"));
    }

    record StatusUpdate(String status) {}

    /** Marca una sugerencia como pendiente, revisada o descartada. */
    @PatchMapping("/api/admin/suggestions/{id}")
    public ResponseEntity<?> updateSuggestion(HttpServletRequest http, @PathVariable long id,
                                              @RequestBody(required = false) StatusUpdate update) {
        ResponseEntity<?> no = denied(http);
        if (no != null) {
            return no;
        }
        String status = update == null ? null : update.status();
        if (!"pending".equals(status) && !"reviewed".equals(status) && !"dismissed".equals(status)) {
            return ResponseEntity.badRequest().build();
        }
        int changed = jdbc.sql("UPDATE suggestions SET status = :status WHERE id = :id")
                .param("status", status).param("id", id).update();
        if (changed > 0 && !"pending".equals(status)) {
            jdbc.sql("DELETE FROM suggestion_photos WHERE suggestion_id = :id").param("id", id).update();
        }
        return changed == 0 ? ResponseEntity.notFound().build() : ResponseEntity.noContent().build();
    }

    /**
     * Las últimas conversaciones con todos sus mensajes (preguntas ya sin datos personales: ver PersonalData).
     * internas=true incluye también las nuestras (marcadas con ?interno), para probar cosas.
     * before pasa a las anteriores: solo salen las de last_at menor que él (para paginar, el last_at de la última recibida).
     */
    @GetMapping("/api/admin/conversations")
    public ResponseEntity<?> conversations(HttpServletRequest http,
                                           @RequestParam(defaultValue = "false") boolean internas,
                                           @RequestParam(defaultValue = "150") int limit,
                                           @RequestParam(required = false) Instant before) {
        ResponseEntity<?> no = denied(http);
        if (no != null) {
            return no;
        }
        // Sin before, una fecha lejana: así la consulta es siempre la misma y no hay parámetros NULL sin tipo.
        Timestamp limitAt = Timestamp.from(before != null ? before : Instant.parse("9999-01-01T00:00:00Z"));
        List<Map<String, Object>> conversations = jdbc.sql("""
                SELECT * FROM (
                    SELECT c.id, c.created_at AS started, c.internal, c.document_name, c.document_text,
                           (SELECT max(m.created_at) FROM chat_messages m WHERE m.conversation_id = c.id) AS last_at,
                           p.country, p.referrer
                    FROM conversations c
                    LEFT JOIN page_views p ON p.visitor_hash = c.visitor_hash AND p.day = c.created_at::date
                    WHERE (:internas OR NOT c.internal)
                      AND EXISTS (SELECT 1 FROM chat_messages m WHERE m.conversation_id = c.id)
                ) found
                WHERE last_at < :before
                -- Primero las que tienen la pregunta más reciente, aunque la conversación empezara antes.
                ORDER BY last_at DESC NULLS LAST
                LIMIT :limit
                """)
                .param("internas", internas)
                .param("before", limitAt)
                .param("limit", Math.min(Math.max(limit, 1), 500))
                .query().listOfRows();
        if (conversations.isEmpty()) {
            return ResponseEntity.ok(conversations);
        }
        List<UUID> ids = conversations.stream().map(c -> (UUID) c.get("id")).toList();
        Map<UUID, List<Map<String, Object>>> byConversation = new LinkedHashMap<>();
        for (Map<String, Object> m : jdbc.sql("""
                SELECT conversation_id, role, content, created_at AS at, feedback, feedback_reason, latency_ms,
                       suggestions, from_suggestion
                FROM chat_messages WHERE conversation_id IN (:ids) ORDER BY id
                """).param("ids", ids).query().listOfRows()) {
            byConversation.computeIfAbsent((UUID) m.remove("conversation_id"), k -> new ArrayList<>()).add(m);
        }
        conversations.forEach(c -> c.put("messages", byConversation.getOrDefault((UUID) c.get("id"), List.of())));
        return ResponseEntity.ok(conversations);
    }
}
