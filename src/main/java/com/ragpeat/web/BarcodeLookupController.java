package com.ragpeat.web;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;
import org.jsoup.Jsoup;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PropertiesLoaderUtils;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * GET /api/barcode/{code}: busca ingredientes en Open Food Facts y Mercadona y aplica el filtro de la guía.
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
                           String ingredients, String offUrl, String storeUrl, String verdict, List<String> flags,
                           List<String> matches, String labelImage) {}

    record RawProduct(String name, String brand, String store, String quantity, String ingredients,
                      List<String> additiveTags, String offUrl, String storeUrl, String labelImage) {
        RawProduct(String name, String brand, String store, String quantity, String ingredients,
                   List<String> additiveTags, String offUrl, String storeUrl) {
            this(name, brand, store, quantity, ingredients, additiveTags, offUrl, storeUrl, null);
        }
    }

    record ReviewedLabel(String ingredients) {}

    /** De dónde salen los datos: internet, o una función en los tests. */
    interface Fetcher {
        Optional<RawProduct> fetch(String code) throws IOException, InterruptedException;

        default Optional<RawProduct> fetch(String code, boolean en) throws IOException, InterruptedException {
            return fetch(code);
        }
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

    /** De dónde salen los EAN que no conoce Open Food Facts: Google vía SerpApi, o una función en los tests. */
    interface WebSearch {
        Optional<RawProduct> search(String code) throws IOException, InterruptedException;

        default Optional<RawProduct> search(String code, boolean en) throws IOException, InterruptedException {
            return search(code);
        }
    }

    /** Memoria permanente de la búsqueda web. get: vacío = no consultado; Optional.of(vacío) = consultado y sin resultado. */
    interface WebCache {
        Optional<Optional<RawProduct>> get(String code);

        boolean reserveSearch();

        void put(String code, Optional<RawProduct> result);
    }

    static final class JdbcWebCache implements WebCache {
        private static final Logger log = LoggerFactory.getLogger(JdbcWebCache.class);
        private final JdbcClient jdbc;

        JdbcWebCache(JdbcClient jdbc) {
            this.jdbc = jdbc;
        }

        @Override
        public Optional<Optional<RawProduct>> get(String code) {
            try {
                return jdbc.sql("SELECT found, product_name, store, url FROM barcode_web_cache WHERE code = :code")
                        .param("code", code)
                        .query((rs, i) -> rs.getBoolean("found")
                                ? Optional.of(new RawProduct(rs.getString("product_name"), null, rs.getString("store"), null, null,
                                        List.<String>of(), null, rs.getString("url")))
                                : Optional.<RawProduct>empty())
                        .optional();
            } catch (RuntimeException e) {
                log.warn("No se pudo leer la caché web: {}", e.toString());
                return Optional.empty();
            }
        }

        @Override
        public boolean reserveSearch() {
            try {
                return RequestBudget.reserve(jdbc, "barcode_web",
                        LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1), MONTHLY_WEB_LIMIT);
            } catch (RuntimeException e) {
                log.warn("Barcode search budget unavailable");
                return false;
            }
        }

        @Override
        public void put(String code, Optional<RawProduct> result) {
            try {
                jdbc.sql("""
                        INSERT INTO barcode_web_cache (code, found, product_name, store, url)
                        VALUES (:code, :found, :name, :store, :url) ON CONFLICT (code) DO NOTHING
                        """)
                        .param("code", code).param("found", result.isPresent())
                        .param("name", result.map(RawProduct::name).orElse(null))
                        .param("store", result.map(RawProduct::store).orElse(null))
                        .param("url", result.map(RawProduct::storeUrl).orElse(null))
                        .update();
            } catch (RuntimeException e) {
                log.warn("No se pudo guardar la caché web: {}", e.toString());
            }
        }
    }

    static final int MONTHLY_WEB_LIMIT = 240;
    private static final Logger log = LoggerFactory.getLogger(BarcodeLookupController.class);
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static final Map<String, String> STORE_HOSTS = Map.ofEntries(
            Map.entry("mercadona.es", "Mercadona"), Map.entry("carrefour.es", "Carrefour"), Map.entry("consum.es", "Consum"),
            Map.entry("alcampo.es", "Alcampo"), Map.entry("dia.es", "Dia"), Map.entry("eroski.es", "Eroski"),
            Map.entry("elcorteingles.es", "El Corte Inglés"), Map.entry("hipercor.es", "El Corte Inglés"),
            Map.entry("lidl.es", "Lidl"), Map.entry("aldi.es", "Aldi"), Map.entry("bmsupermercados.es", "BM"),
            Map.entry("ahorramas.com", "Ahorramás"), Map.entry("lupaonline.com", "Lupa"),
            Map.entry("walmart.com", "Walmart"), Map.entry("target.com", "Target"), Map.entry("kroger.com", "Kroger"),
            Map.entry("wegmans.com", "Wegmans"), Map.entry("hy-vee.com", "Hy-Vee"), Map.entry("heb.com", "H-E-B"),
            Map.entry("costco.com", "Costco"), Map.entry("costcobusinessdelivery.com", "Costco"),
            Map.entry("wholefoodsmarket.com", "Whole Foods Market"), Map.entry("traderjoes.com", "Trader Joe's"),
            Map.entry("aldi.us", "Aldi"), Map.entry("publix.com", "Publix"), Map.entry("safeway.com", "Safeway"),
            Map.entry("samsclub.com", "Sam's Club"), Map.entry("bjs.com", "BJ's Wholesale Club"),
            Map.entry("amazon.com", "Amazon"));
    private static final String STORE_NAMES = "Carrefour|Consum|Alcampo|El Corte Inglés|Hipercor|Dia|Eroski|Mercadona|Lidl|Aldi|SoySuper"
            + "|BM Supermercados|Ahorramás|Lupa|Amazon\\.es|Amazon\\.com|Walmart|Target|Kroger|Wegmans|Hy-Vee|H-E-B|Costco"
            + "|Whole Foods Market|Trader Joe's|Publix|Safeway|Sam's Club|BJ's Wholesale Club|Open Food Facts"
            + "|Supermercado[^|\\-–—]*|[^|\\-–—]*online[^|\\-–—]*";
    private static final Pattern TITLE_SUFFIX = Pattern.compile("\\s*[|\\-–—·]\\s*(?:" + STORE_NAMES + ")\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern TITLE_NOISE = Pattern.compile("\\b(comprar online|compra online|supermercado)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern GENERIC_TITLE = Pattern.compile("^(c[oó]digo de barras|ean|barcode|gtin|upc)\\b.*$", Pattern.CASE_INSENSITIVE);

    static String cleanWebTitle(String title, String code) {
        if (title == null) {
            return null;
        }
        String cleaned = title.replace(code, " ").strip();
        String previous;
        do {
            previous = cleaned;
            cleaned = TITLE_SUFFIX.matcher(cleaned).replaceFirst("").strip();
        } while (!cleaned.equals(previous));
        cleaned = TITLE_NOISE.matcher(cleaned).replaceAll(" ").replaceAll("\\s{2,}", " ")
                .replaceAll("^[\\s|\\-–—:·,]+|[\\s|\\-–—:·,]+$", "");
        if (cleaned.length() < 3 || !cleaned.matches(".*\\p{L}{3,}.*") || GENERIC_TITLE.matcher(cleaned).matches()) {
            return null;
        }
        return cleaned;
    }

    static String storeOf(String link) {
        try {
            String host = URI.create(link).getHost();
            if (host == null) {
                return null;
            }
            String lower = host.toLowerCase();
            return STORE_HOSTS.entrySet().stream()
                    .filter(e -> lower.equals(e.getKey()) || lower.endsWith("." + e.getKey()))
                    .map(Map.Entry::getValue).findFirst().orElse(null);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static final List<String> GENERIC_HOST_LABELS = List.of("www", "tienda", "shop", "online", "es", "com", "net", "org", "eu");

    private static String normalize(String text) {
        return text == null ? "" : Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").strip();
    }

    /** El título es solo el nombre de la tienda o del dominio (p. ej. «Makro» en tienda.makro.es), no de un producto. */
    static boolean isStoreOnlyTitle(String cleaned, String store, String source, String link) {
        String name = normalize(cleaned);
        if (name.isEmpty()) {
            return true;
        }
        String normalizedSource = normalize(source);
        if (name.equals(normalize(store)) || name.equals(normalizedSource) || normalizedSource.startsWith(name + " ")) {
            return true;
        }
        try {
            String host = URI.create(link == null ? "" : link).getHost();
            if (host != null) {
                for (String label : host.toLowerCase(Locale.ROOT).split("\\.")) {
                    if (!GENERIC_HOST_LABELS.contains(label) && name.equals(normalize(label))) {
                        return true;
                    }
                }
            }
        } catch (RuntimeException e) {
            return false;
        }
        return false;
    }

    private static boolean mentionsCode(JsonNode item, String code) {
        for (String field : List.of("title", "snippet", "link", "displayed_link")) {
            if (item.path(field).asText("").contains(code)) {
                return true;
            }
        }
        return false;
    }

    static Optional<RawProduct> parseSerpApiResponse(String code, JsonNode root) {
        JsonNode info = root.path("search_information");
        String state = info.path("organic_results_state").asText("").toLowerCase(Locale.ROOT);
        if (state.contains("empty") || state.contains("no results") || state.contains("without quotes")
                || !info.path("spelling_fix").asText("").isBlank() || !info.path("showing_results_for").asText("").isBlank()) {
            return Optional.empty();
        }
        boolean exact = state.contains("results for exact spelling");
        for (String section : List.of("organic_results", "shopping_results", "immersive_products")) {
            for (JsonNode item : root.path(section)) {
                if (section.equals("organic_results") && !exact && !mentionsCode(item, code)) {
                    continue;
                }
                String name = cleanWebTitle(item.path("title").asText(""), code);
                if (name == null) {
                    continue;
                }
                String link = item.path("link").asText(item.path("product_link").asText(""));
                String source = item.path("source").asText("");
                String hostStore = storeOf(link);
                if (isStoreOnlyTitle(name, hostStore, source, link) || (name.split("\\s+").length < 2 && name.length() < 5)) {
                    continue;
                }
                String store = hostStore != null ? hostStore : cutValue(source);
                String safeLink = link != null && (link.startsWith("https://") || link.startsWith("http://")) ? link : null;
                return Optional.of(new RawProduct(name, null, store, null, null, List.of(), null, safeLink));
            }
        }
        return Optional.empty();
    }

    private static String cutValue(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    /** Las tiendas de Open Food Facts a veces llegan como JSON o con entidades HTML: se queda con el texto o lo descarta. */
    static String cleanStore(String raw) {
        if (raw == null) {
            return null;
        }
        String text = raw.replace("&quot;", "\"").replace("&amp;", "&").strip();
        if (text.startsWith("[") || text.startsWith("{")) {
            try {
                JsonNode node = JSON.readTree(text);
                JsonNode first = node.isArray() ? node.path(0) : node;
                String value = first.isObject() ? first.path("value").asText("") : first.asText("");
                return cutValue(value);
            } catch (RuntimeException e) {
                return null;
            }
        }
        return text.isEmpty() ? null : text;
    }

    /** Google España o EE. UU. vía SerpApi. La clave nunca se escribe en mensajes ni en logs. */
    static final class SerpApiWebSearch implements WebSearch {
        private final String apiKey;
        private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();

        SerpApiWebSearch(String apiKey) {
            this.apiKey = apiKey;
        }

        @Override
        public Optional<RawProduct> search(String code) throws IOException, InterruptedException {
            return search(code, false);
        }

        @Override
        public Optional<RawProduct> search(String code, boolean en) throws IOException, InterruptedException {
            String locale = en ? "google_domain=google.com&gl=us&hl=en" : "google_domain=google.es&gl=es&hl=es";
            String url = "https://serpapi.com/search.json?engine=google&" + locale + "&num=5&q="
                    + URLEncoder.encode("\"" + code + "\"", StandardCharsets.UTF_8) + "&nfpr=1&api_key=" + URLEncoder.encode(apiKey, StandardCharsets.UTF_8);
            HttpResponse<String> response;
            try {
                response = client.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                        .header("Accept", "application/json").GET().build(), HttpResponse.BodyHandlers.ofString());
            } catch (IOException e) {
                throw new IOException("Error de red en SerpApi");
            }
            if (response.statusCode() != 200) {
                throw new IOException("HTTP " + response.statusCode() + " en SerpApi");
            }
            return parseSerpApiResponse(code, JSON.readTree(response.body()));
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
    private final RateLimiter labelLimiter;
    private final Map<String, Cached> cache = new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Cached> eldest) {
            return size() > MAX_CACHE;
        }
    };

    private final WebSearch webSearch;
    private final WebCache webCache;
    private final Map<String, CompletableFuture<Optional<RawProduct>>> searching = new ConcurrentHashMap<>();

    @Autowired
    public BarcodeLookupController(JdbcClient jdbc, ClientInfo clientInfo, GeoLocator geo,
                                   @Value("${serpapi.api-key:}") String serpApiKey) {
        this(new HttpFetcher(), clientInfo, new RateLimiter(30, Duration.ofHours(1), 100, 500, Clock.systemUTC()),
                Clock.systemUTC(), new JdbcScanLog(jdbc), geo, new RateLimiter(60, Duration.ofHours(1), 200, 2000, Clock.systemUTC()),
                serpApiKey == null || serpApiKey.isBlank() ? null : new SerpApiWebSearch(serpApiKey.strip()),
                new JdbcWebCache(jdbc));
    }

    BarcodeLookupController(Fetcher fetcher, ClientInfo clientInfo, RateLimiter limiter, Clock clock) {
        this(fetcher, clientInfo, limiter, clock, (code, source, verdict, name, brand, store, country) -> { },
                null, new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock));
    }

    BarcodeLookupController(Fetcher fetcher, ClientInfo clientInfo, RateLimiter limiter, Clock clock, ScanLog scanLog,
                            GeoLocator geo, RateLimiter logLimiter) {
        this(fetcher, clientInfo, limiter, clock, scanLog, geo, logLimiter, null, null);
    }

    BarcodeLookupController(Fetcher fetcher, ClientInfo clientInfo, RateLimiter limiter, Clock clock, ScanLog scanLog,
                            GeoLocator geo, RateLimiter logLimiter, WebSearch webSearch, WebCache webCache) {
        this.webSearch = webSearch;
        this.webCache = webCache;
        this.fetcher = fetcher;
        this.clientInfo = clientInfo;
        this.limiter = limiter;
        this.clock = clock;
        this.scanLog = scanLog;
        this.geo = geo;
        this.logLimiter = logLimiter;
        this.labelLimiter = new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock);
    }

    // Reuse the barcode rules without linking private label text to a product, cache or visit.
    @PostMapping(value = "/api/barcode/label", consumes = "application/json")
    public ResponseEntity<BarcodeIngredientChecker.Result> checkLabel(@RequestBody(required = false) ReviewedLabel label,
                                                                      @RequestParam(defaultValue = "es") String lang,
                                                                      HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();
        }
        String text = label == null ? null : label.ingredients();
        if (text == null || text.length() > 3000 || text.chars().filter(Character::isLetter).limit(3).count() < 3) {
            return ResponseEntity.badRequest().build();
        }
        if (!labelLimiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.status(429).build();
        }
        boolean en = "en".equalsIgnoreCase(lang);
        return ResponseEntity.ok().header("Cache-Control", "no-store")
                .body(BarcodeIngredientChecker.check(text, List.of(), en));
    }

    @GetMapping("/api/barcode/{code}")
    public ResponseEntity<BarcodeResponse> lookup(@PathVariable String code,
                                                  @RequestParam(defaultValue = "es") String lang,
                                                  HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();
        }
        if (code == null || !code.matches("\\d{8,14}")) {
            return ResponseEntity.badRequest().build();
        }
        boolean en = "en".equalsIgnoreCase(lang);
        String cacheKey = (en ? "en:" : "es:") + code;
        BarcodeResponse hit = cached(cacheKey);
        if (hit != null) {
            logLookup(hit, http);
            return ResponseEntity.ok(hit);
        }
        if (!limiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.status(429).build();
        }
        Optional<RawProduct> raw;
        try {
            raw = fetcher.fetch(code, en);
        } catch (IOException e) {
            return ResponseEntity.status(503).build();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return ResponseEntity.status(503).build();
        }
        if (raw.isEmpty() && webSearch != null && webCache != null) {
            try {
                raw = webLookup(code, en);
            } catch (IOException e) {
                // A temporary failure must not become a 24-hour negative cache entry.
                log.warn("Barcode web lookup unavailable");
                BarcodeResponse missing = notFound(code);
                logLookup(missing, http);
                return ResponseEntity.ok(missing);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return ResponseEntity.status(503).build();
            }
        }
        BarcodeResponse response = raw.map(p -> build(code, p, en)).orElseGet(() -> notFound(code));
        store(cacheKey, response);
        logLookup(response, http);
        return ResponseEntity.ok(response);
    }

    /** Busca en Google (SerpApi) un EAN desconocido; aciertos y fallos se guardan para no repetir nunca la consulta. */
    private Optional<RawProduct> webLookup(String code, boolean en) throws IOException, InterruptedException {
        Optional<Optional<RawProduct>> known = webCache.get(code);
        if (known.isPresent()) {
            return known.get();
        }
        var pending = new CompletableFuture<Optional<RawProduct>>();
        var existing = searching.putIfAbsent(code, pending);
        if (existing != null) {
            try {
                return existing.get();
            } catch (ExecutionException e) {
                throw new IOException("Web lookup failed", e.getCause());
            }
        }
        try {
            known = webCache.get(code);
            Optional<RawProduct> found = known.orElse(Optional.empty());
            if (known.isEmpty() && webCache.reserveSearch()) {
                found = webSearch.search(code, en);
                webCache.put(code, found);
            }
            pending.complete(found);
            return found;
        } catch (IOException | InterruptedException | RuntimeException e) {
            pending.completeExceptionally(e);
            throw e;
        } finally {
            searching.remove(code, pending);
        }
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
        return new BarcodeResponse(false, code, null, null, null, null, null, null, null, "unknown", List.of(), List.of(), null);
    }

    private static BarcodeResponse build(String code, RawProduct p, boolean en) {
        String ingredients = BarcodeIngredientChecker.cleanIngredients(p.ingredients());
        BarcodeIngredientChecker.Result result = BarcodeIngredientChecker.check(ingredients, p.additiveTags(), en);
        return new BarcodeResponse(true, code, p.name(), p.brand(), p.store(), p.quantity(),
                ingredients.isEmpty() ? null : ingredients, p.offUrl(), p.storeUrl(), result.verdict(), result.flags(),
                result.matches(), result.verdict().equals("unknown") ? p.labelImage() : null);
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

    /** An OFF link or a local ID is only a hint. Mercadona must confirm the scanned EAN. */
    static final class HttpFetcher implements Fetcher {
        private static final String USER_AGENT = "PeatyingBarcodeLookup/1.0 (https://peatying.com)";
        private static final Pattern STORE_LINK = Pattern.compile("https://tienda\\.mercadona\\.es/product/(\\d{1,8})(?:/.*)?");
        private static final Pattern LABEL = Pattern.compile(
                "https://images\\.openfoodfacts\\.org/images/products/([0-9/]+)/ingredients_[a-z]{2}\\.\\d+\\.(?:full|\\d+)\\.jpg");
        private final Properties storeIds;
        private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();

        HttpFetcher() {
            try {
                storeIds = PropertiesLoaderUtils.loadProperties(new ClassPathResource("mercadona-ean.properties"));
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }

        @Override
        public Optional<RawProduct> fetch(String code) throws IOException, InterruptedException {
            return fetch(code, false);
        }

        @Override
        public Optional<RawProduct> fetch(String code, boolean en) throws IOException, InterruptedException {
            JsonNode off;
            try {
                off = get("https://world.openfoodfacts.org/api/v2/product/" + code + ".json?fields=code,product_name,"
                        + "product_name_es,product_name_en,generic_name,brands,stores,quantity,ingredients_text_es,"
                        + "ingredients_text_en,ingredients_text,additives_tags,image_ingredients_url,link");
            } catch (IOException unavailable) {
                if (!en || code.startsWith("8480000")) {
                    Optional<RawProduct> store = fromMercadona(code, null, null);
                    if (store.isPresent()) return store;
                }
                throw unavailable;
            }
            RawProduct base = parseOff(code, off, en).orElse(null);
            if (base != null && base.ingredients() != null) return Optional.of(base);
            if (en && !code.startsWith("8480000")) return Optional.ofNullable(base);
            String link = base == null ? null : off.path("product").path("link").asText("");
            return fromMercadona(code, base, link).or(() -> Optional.ofNullable(base));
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
            return JSON.readTree(response.body());
        }

        static Optional<RawProduct> parseOff(String code, JsonNode root) {
            return parseOff(code, root, false);
        }

        static Optional<RawProduct> parseOff(String code, JsonNode root, boolean en) {
            if (root == null || root.path("status").asInt(0) != 1) {
                return Optional.empty();
            }
            JsonNode p = root.path("product");
            if (!code.replaceFirst("^0+", "").equals(p.path("code").asText("").replaceFirst("^0+", ""))) {
                return Optional.empty();
            }
            String name = en
                    ? firstText(p, "product_name_en", "product_name", "product_name_es", "generic_name")
                    : firstText(p, "product_name_es", "product_name", "product_name_en", "generic_name");
            String ingredients = en
                    ? firstText(p, "ingredients_text_en", "ingredients_text", "ingredients_text_es")
                    : firstText(p, "ingredients_text_es", "ingredients_text_en", "ingredients_text");
            var image = LABEL.matcher(p.path("image_ingredients_url").asText(""));
            String label = image.matches() && image.group(1).replace("/", "").equals(p.path("code").asText())
                    ? image.group() : null;
            List<String> tags = new ArrayList<>();
            p.path("additives_tags").forEach(t -> tags.add(t.asText()));
            String brands = p.path("brands").asText("");
            String brand = brands.isBlank() ? null : brands.split(",")[0].trim();
            String stores = p.path("stores").asText("");
            String offUrl = en
                    ? "https://us.openfoodfacts.org/product/" + code
                    : "https://es.openfoodfacts.org/producto/" + code;
            return Optional.of(new RawProduct(name, brand, cleanStore(stores),
                    blankToNull(p.path("quantity").asText("")), ingredients, tags,
                    offUrl, null, label));
        }

        String mercadonaId(String code, String link) {
            if (code.startsWith("8480000") && code.length() == 13) {
                return code.substring(7, 12).replaceFirst("^0+(?!$)", "");
            }
            String id = storeIds.getProperty(code);
            if (id != null) return id;
            var match = STORE_LINK.matcher(link == null ? "" : link);
            return match.matches() ? match.group(1) : null;
        }

        private Optional<RawProduct> fromMercadona(String code, RawProduct base, String link) throws InterruptedException {
            String id = mercadonaId(code, link);
            if (id == null) return Optional.empty();
            JsonNode root;
            try {
                root = get("https://tienda.mercadona.es/api/products/" + id + "/?lang=es&wh=mad1");
            } catch (IOException e) {
                return Optional.empty();
            }
            return parseMercadona(code, base, root);
        }

        static Optional<RawProduct> parseMercadona(String code, RawProduct base, JsonNode root) {
            if (root == null || !code.equals(root.path("ean").asText()) || root.path("display_name").asText("").isBlank()) {
                return Optional.empty();
            }
            String ingredients = Jsoup.parseBodyFragment(root.path("nutrition_information").path("ingredients").asText("")).text();
            if (ingredients.isBlank() && base != null) return Optional.empty();
            String brand = firstText(root, "brand");
            String url = root.path("share_url").asText("");
            return Optional.of(new RawProduct(root.path("display_name").asText(), brand == null && base != null ? base.brand() : brand,
                    "Mercadona", base == null ? null : base.quantity(), blankToNull(ingredients), List.of(),
                    base == null ? null : base.offUrl(), STORE_LINK.matcher(url).matches() ? url : null));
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
