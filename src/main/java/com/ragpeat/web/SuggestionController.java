package com.ragpeat.web;

import java.time.Clock;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.ragpeat.chat.DocumentReader;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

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
 *
 * Las propuestas de producto pueden llevar hasta 2 fotos (JPG, PNG o WebP de menos de 1,5 MB, comprobadas por su
 * contenido) en un envío multipart; se guardan en la base de datos y se borran al revisar la sugerencia.
 */
@RestController
public class SuggestionController {

    /** Lo que manda la página. "website" es el campo trampa. */
    record SuggestionRequest(String kind, String page, String message, String product, String store, String url,
                             String contact, String website) {}

    /** Los datos ya recortados y validados. */
    record Clean(String kind, String page, String message, String product, String store, String url, String contact) {}

    record Photo(String contentType, byte[] data) {}

    static final int MAX_PHOTOS = 2;
    static final int MAX_PHOTO_BYTES = 1_500_000;

    /** Tope de sugerencias pendientes de revisar: pasado, el buzón responde 429 hasta que se revisen. */
    static final long MAX_PENDING = 300;

    /** Dónde se guardan: la base de datos, o una lista en los tests. */
    interface Store {
        void save(Clean suggestion, String country);

        default void save(Clean suggestion, String country, List<Photo> photos) {
            save(suggestion, country);
        }

        default long pendingCount() {
            return 0;
        }
    }

    /** El buzón en PostgreSQL. */
    private static final class JdbcStore implements Store {
        private final JdbcClient jdbc;
        private final TransactionTemplate tx;

        JdbcStore(JdbcClient jdbc, TransactionTemplate tx) {
            this.jdbc = jdbc;
            this.tx = tx;
        }

        @Override
        public void save(Clean suggestion, String country) {
            insert(suggestion, country);
        }

        @Override
        public void save(Clean suggestion, String country, List<Photo> photos) {
            tx.executeWithoutResult(status -> {
                long id = insert(suggestion, country);
                for (Photo photo : photos) {
                    jdbc.sql("INSERT INTO suggestion_photos (suggestion_id, content_type, data) VALUES (:id, :type, :data)")
                            .param("id", id)
                            .param("type", photo.contentType())
                            .param("data", photo.data())
                            .update();
                }
            });
        }

        private long insert(Clean suggestion, String country) {
            return jdbc.sql("""
                    INSERT INTO suggestions (kind, page, message, product, store, url, contact, country)
                    VALUES (:kind, :page, :message, :product, :store, :url, :contact, :country)
                    RETURNING id
                    """)
                    .param("kind", suggestion.kind())
                    .param("page", suggestion.page())
                    .param("message", suggestion.message())
                    .param("product", suggestion.product())
                    .param("store", suggestion.store())
                    .param("url", suggestion.url())
                    .param("contact", suggestion.contact())
                    .param("country", country)
                    .query(Long.class)
                    .single();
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
    public SuggestionController(JdbcClient jdbc, ClientInfo clientInfo, GeoLocator geo, PlatformTransactionManager transactions) {
        this(new JdbcStore(jdbc, new TransactionTemplate(transactions)), clientInfo, geo, new RateLimiter(3, Duration.ofHours(1), 10, 50, Clock.systemUTC()));
    }

    SuggestionController(Store store, ClientInfo clientInfo, GeoLocator geo, RateLimiter limiter) {
        this.store = store;
        this.clientInfo = clientInfo;
        this.geo = geo;
        this.limiter = limiter;
    }

    @PostMapping(value = "/api/suggestions", consumes = MediaType.APPLICATION_JSON_VALUE)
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

    /** Lo mismo con fotos adjuntas (solo en propuestas de producto): multipart/form-data. */
    @PostMapping(value = "/api/suggestions", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Void> createMultipart(@RequestParam(required = false) String kind,
            @RequestParam(required = false) String page, @RequestParam(required = false) String message,
            @RequestParam(required = false) String product, @RequestParam(value = "store", required = false) String storeName,
            @RequestParam(required = false) String url, @RequestParam(required = false) String contact,
            @RequestParam(required = false) String website,
            @RequestParam(value = "photos", required = false) List<MultipartFile> photos, HttpServletRequest http)
            throws IOException {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();
        }
        if (website != null && !website.isBlank()) {
            return ResponseEntity.noContent().build();
        }
        List<Photo> valid = new ArrayList<>();
        List<MultipartFile> sent = photos == null ? List.of() : photos.stream().filter(f -> !f.isEmpty()).toList();
        if (sent.size() > MAX_PHOTOS) {
            return ResponseEntity.badRequest().build();
        }
        for (MultipartFile file : sent) {
            if (file.getSize() > MAX_PHOTO_BYTES) {
                return ResponseEntity.badRequest().build();
            }
            byte[] bytes = file.getBytes();
            Optional<DocumentReader.Kind> type = DocumentReader.detect(bytes);
            String contentType = type.map(SuggestionController::contentTypeOf).orElse(null);
            if (contentType == null) {
                return ResponseEntity.badRequest().build();
            }
            valid.add(new Photo(contentType, bytes));
        }
        Optional<Clean> clean = validate(new SuggestionRequest(kind, page, message, product, storeName, url, contact, website),
                !valid.isEmpty());
        if (clean.isEmpty()) {
            return ResponseEntity.badRequest().build();
        }
        if (!limiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.status(429).build();
        }
        if (store.pendingCount() >= MAX_PENDING) {
            return ResponseEntity.status(429).build();
        }
        store.save(clean.get(), geo.country(clientInfo.ip(http)), valid);
        return ResponseEntity.status(201).build();
    }

    private static String contentTypeOf(DocumentReader.Kind kind) {
        return switch (kind) {
            case JPEG -> "image/jpeg";
            case PNG -> "image/png";
            case WEBP -> "image/webp";
            default -> null;
        };
    }

    static Optional<Clean> validate(SuggestionRequest r) {
        return validate(r, false);
    }

    /** Recorta los textos (vacío = null) y comprueba las reglas de cada tipo; vacío si algo no vale. */
    static Optional<Clean> validate(SuggestionRequest r, boolean hasPhotos) {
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
        if (hasPhotos && "feedback".equals(kind)) {
            return Optional.empty();
        }
        if (hasPhotos && "product".equals(kind) && product == null) {
            product = "[Foto]";
        }
        if ("feedback".equals(kind)) {
            if (message == null || message.length() < 3) {
                return Optional.empty();
            }
        } else {
            if (product == null || (!hasPhotos && product.length() < 2) || product.length() > 200 || tooLong(store, 100)) {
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
