package com.ragpeat.web;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * GET /api/barcode/{code}: busca un código de barras en Open Food Facts (y, para los 8480000… de Hacendado, en la
 * web de Mercadona) y devuelve si sus ingredientes pasan el filtro de la guía. Anónimo: no se guarda nada.
 *
 * Contra el abuso: 403 si la pide otra web (Sec-Fetch-Site: cross-site), 400 si el código no son 8–14 dígitos, caché
 * en memoria (500 códigos, 24 h, también los no encontrados) que no gasta cupo, y solo los fallos de caché cuentan
 * para el límite: 30 por IP y hora, 100 por IP y día y 500 al día en total (429 si se pasan).
 *
 * Cada consulta se apunta de forma anónima (código, resultado y país; nunca la IP) para saber qué productos se
 * escanean y cuáles faltan en la guía; apuntar tiene su propio límite y un fallo de la base de datos no afecta al escáner.
 */
@RestController
public class BarcodeLookupController {

    record BarcodeResponse(boolean found, String code, String name, String brand, String store, String quantity,
                           String ingredients, String offUrl, String storeUrl, String verdict, List<String> flags) {}

    record RawProduct(String name, String brand, String store, String quantity, String ingredients,
                      List<String> additiveTags, String offUrl, String storeUrl) {}

    /** De dónde salen los datos: internet, o una función en los tests. */
    interface Fetcher {
        Optional<RawProduct> fetch(String code) throws IOException, InterruptedException;
    }

    /** Los aciertos de la guía que manda la página (POST /api/barcode/hit). */
    record CatalogHit(String code, String name, String brand, String store) {}

    /** Dónde se apuntan los escaneos: la base de datos, o nada / una lista en los tests. */
    interface ScanLog {
        void record(String code, String source, String verdict, String productName, String brand, String store, String country);
    }

    private static final class JdbcScanLog implements ScanLog {
        private static final Logger log = LoggerFactory.getLogger(JdbcScanLog.class);
        private final JdbcClient jdbc;

        JdbcScanLog(JdbcClient jdbc) {
            this.jdbc = jdbc;
        }

        @Override
        public void record(String code, String source, String verdict, String productName, String brand, String store, String country) {
            try {
                jdbc.sql("""
                        INSERT INTO barcode_scans (code, source, verdict, product_name, brand, store, country)
                        VALUES (:code, :source, :verdict, :name, :brand, :store, :country)
                        """)
                        .param("code", code).param("source", source).param("verdict", verdict).param("name", productName)
                        .param("brand", brand).param("store", store).param("country", country)
                        .update();
            } catch (RuntimeException e) {
                log.warn("No se pudo apuntar el escaneo: {}", e.toString());
            }
        }
    }

    static final int MAX_CACHE = 500;
    static final Duration CACHE_TTL = Duration.ofHours(24);

    private record Cached(BarcodeResponse response, Instant at) {}

    private final Fetcher fetcher;
    private final ClientInfo clientInfo;
    private final RateLimiter limiter;
    private final Clock clock;
    private final ScanLog scanLog;
    private final GeoLocator geo;
    private final RateLimiter logLimiter;
    private final Map<String, Cached> cache = new LinkedHashMap<>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Cached> eldest) {
            return size() > MAX_CACHE;
        }
    };

    @Autowired
    public BarcodeLookupController(JdbcClient jdbc, ClientInfo clientInfo, GeoLocator geo) {
        this(new HttpFetcher(), clientInfo, new RateLimiter(30, Duration.ofHours(1), 100, 500, Clock.systemUTC()),
                Clock.systemUTC(), new JdbcScanLog(jdbc), geo, new RateLimiter(60, Duration.ofHours(1), 200, 2000, Clock.systemUTC()));
    }

    BarcodeLookupController(Fetcher fetcher, ClientInfo clientInfo, RateLimiter limiter, Clock clock) {
        this(fetcher, clientInfo, limiter, clock, (code, source, verdict, name, brand, store, country) -> { },
                null, new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock));
    }

    BarcodeLookupController(Fetcher fetcher, ClientInfo clientInfo, RateLimiter limiter, Clock clock, ScanLog scanLog,
                            GeoLocator geo, RateLimiter logLimiter) {
        this.fetcher = fetcher;
        this.clientInfo = clientInfo;
        this.limiter = limiter;
        this.clock = clock;
        this.scanLog = scanLog;
        this.geo = geo;
        this.logLimiter = logLimiter;
    }

    @GetMapping("/api/barcode/{code}")
    public ResponseEntity<BarcodeResponse> lookup(@PathVariable String code, HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();
        }
        if (code == null || !code.matches("\\d{8,14}")) {
            return ResponseEntity.badRequest().build();
        }
        BarcodeResponse hit = cached(code);
        if (hit != null) {
            logLookup(hit, http);
            return ResponseEntity.ok(hit);
        }
        if (!limiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.status(429).build();
        }
        Optional<RawProduct> raw;
        try {
            raw = fetcher.fetch(code);
        } catch (IOException e) {
            return ResponseEntity.status(503).build();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return ResponseEntity.status(503).build();
        }
        BarcodeResponse response = raw.map(p -> build(code, p)).orElseGet(() -> notFound(code));
        store(code, response);
        logLookup(response, http);
        return ResponseEntity.ok(response);
    }

    /** La guía ya conoce este producto: la página avisa para contarlo (sin consultar a internet). */
    @PostMapping("/api/barcode/hit")
    public ResponseEntity<Void> catalogHit(@RequestBody(required = false) CatalogHit hit, HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();
        }
        if (hit == null || hit.code() == null || !hit.code().matches("\\d{8,14}")) {
            return ResponseEntity.badRequest().build();
        }
        String ip = clientInfo.ip(http);
        if (logLimiter.tryAcquire(ip)) {
            scanLog.record(hit.code(), "catalog", "in_catalog", cut(hit.name(), 200), cut(hit.brand(), 100), cut(hit.store(), 100), country(ip));
        }
        return ResponseEntity.noContent().build();
    }

    private void logLookup(BarcodeResponse response, HttpServletRequest http) {
        String ip = clientInfo.ip(http);
        if (!logLimiter.tryAcquire(ip)) {
            return;
        }
        String verdict = response.found() ? response.verdict() : "not_found";
        if (!List.of("clean_candidate", "avoid", "unknown", "not_found").contains(verdict)) {
            verdict = "unknown";
        }
        scanLog.record(response.code(), "lookup", verdict, cut(response.name(), 200), cut(response.brand(), 100),
                cut(response.store(), 100), country(ip));
    }

    private String country(String ip) {
        return geo == null ? null : geo.country(ip);
    }

    private static String cut(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.strip();
        return trimmed.isEmpty() ? null : trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
    }

    private static BarcodeResponse notFound(String code) {
        return new BarcodeResponse(false, code, null, null, null, null, null, null, null, "unknown", List.of());
    }

    private static BarcodeResponse build(String code, RawProduct p) {
        String ingredients = BarcodeIngredientChecker.cleanIngredients(p.ingredients());
        BarcodeIngredientChecker.Result result = BarcodeIngredientChecker.check(ingredients, p.additiveTags());
        return new BarcodeResponse(true, code, p.name(), p.brand(), p.store(), p.quantity(),
                ingredients.isEmpty() ? null : ingredients, p.offUrl(), p.storeUrl(), result.verdict(), result.flags());
    }

    private synchronized BarcodeResponse cached(String code) {
        Cached entry = cache.get(code);
        if (entry == null) {
            return null;
        }
        if (Duration.between(entry.at(), clock.instant()).compareTo(CACHE_TTL) >= 0) {
            cache.remove(code);
            return null;
        }
        return entry.response();
    }

    private synchronized void store(String code, BarcodeResponse response) {
        cache.put(code, new Cached(response, clock.instant()));
    }

    /** Open Food Facts y, si no trae ingredientes de un Hacendado, la web de Mercadona. */
    static final class HttpFetcher implements Fetcher {
        private static final String USER_AGENT = "PeatyingBarcodeLookup/1.0 (https://peatying.com)";
        private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();
        private final ObjectMapper mapper = new ObjectMapper();

        @Override
        public Optional<RawProduct> fetch(String code) throws IOException, InterruptedException {
            Optional<RawProduct> off = fromOff(code);
            boolean hasIngredients = off.isPresent() && off.get().ingredients() != null && !off.get().ingredients().isBlank();
            if (!hasIngredients && code.startsWith("8480000") && code.length() == 13) {
                Optional<RawProduct> mercadona = fromMercadona(code, off.orElse(null));
                if (mercadona.isPresent()) {
                    return mercadona;
                }
            }
            return off;
        }

        private JsonNode get(String url) throws IOException, InterruptedException {
            HttpRequest request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(6))
                    .header("User-Agent", USER_AGENT).header("Accept", "application/json").GET().build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 404) {
                return null;
            }
            if (response.statusCode() != 200) {
                throw new IOException("HTTP " + response.statusCode() + " en " + url);
            }
            return mapper.readTree(response.body());
        }

        private Optional<RawProduct> fromOff(String code) throws IOException, InterruptedException {
            JsonNode root = get("https://world.openfoodfacts.org/api/v2/product/" + code + ".json?fields=code,product_name,"
                    + "product_name_es,product_name_en,generic_name,brands,stores,quantity,ingredients_text_es,ingredients_text,additives_tags");
            if (root == null || root.path("status").asInt(0) != 1) {
                return Optional.empty();
            }
            JsonNode p = root.path("product");
            String name = firstText(p, "product_name_es", "product_name", "product_name_en", "generic_name");
            String ingredients = firstText(p, "ingredients_text_es", "ingredients_text");
            List<String> tags = new ArrayList<>();
            p.path("additives_tags").forEach(t -> tags.add(t.asText()));
            String brands = p.path("brands").asText("");
            String brand = brands.isBlank() ? null : brands.split(",")[0].trim();
            String stores = p.path("stores").asText("");
            return Optional.of(new RawProduct(name, brand, stores.isBlank() ? null : stores.trim(),
                    blankToNull(p.path("quantity").asText("")), ingredients, tags,
                    "https://es.openfoodfacts.org/producto/" + code, null));
        }

        private Optional<RawProduct> fromMercadona(String code, RawProduct base) throws IOException, InterruptedException {
            String id = code.substring(7, 12).replaceFirst("^0+(?!$)", "");
            JsonNode root;
            try {
                root = get("https://tienda.mercadona.es/api/products/" + id + "/?lang=es&wh=mad1");
            } catch (IOException e) {
                return Optional.empty();
            }
            if (root == null || root.path("display_name").asText("").isBlank()) {
                return Optional.empty();
            }
            String ingredients = root.path("nutrition_information").path("ingredients").asText("").replaceAll("<[^>]*>", " ");
            return Optional.of(new RawProduct(root.path("display_name").asText(), "Hacendado", "Mercadona",
                    base == null ? null : base.quantity(), ingredients.isBlank() ? null : ingredients, base == null ? List.of() : base.additiveTags(),
                    base == null ? null : base.offUrl(), blankToNull(root.path("share_url").asText(""))));
        }

        private static String firstText(JsonNode node, String... fields) {
            for (String field : fields) {
                String value = node.path(field).asText("").trim();
                if (!value.isEmpty()) {
                    return value;
                }
            }
            return null;
        }

        private static String blankToNull(String value) {
            return value == null || value.isBlank() ? null : value.trim();
        }
    }
}
