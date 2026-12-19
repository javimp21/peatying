package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import com.ragpeat.web.BarcodeLookupController.BarcodeResponse;
import com.ragpeat.web.BarcodeLookupController.Fetcher;
import com.ragpeat.web.BarcodeLookupController.HttpFetcher;
import com.ragpeat.web.BarcodeLookupController.RawProduct;
import com.ragpeat.web.BarcodeLookupController.ReviewedLabel;
import com.ragpeat.web.BarcodeLookupController.WebCache;
import com.ragpeat.web.BarcodeLookupController.WebSearch;
import java.util.ArrayList;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

class BarcodeLookupControllerTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final AtomicInteger calls = new AtomicInteger();
    private Instant now = Instant.parse("2026-12-04T10:00:00Z");
    private final Clock clock = new Clock() {
        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    };

    private BarcodeLookupController controller(Fetcher fetcher, RateLimiter limiter) {
        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.9");
        return new BarcodeLookupController(fetcher, clientInfo, limiter, clock);
    }

    private BarcodeLookupController controller(Fetcher fetcher) {
        return controller(fetcher, new RateLimiter(30, Duration.ofHours(1), 100, 500, clock));
    }

    private static RawProduct product(String ingredients, List<String> tags) {
        return new RawProduct("Galletas", "Marca", "Súper", "200 g", ingredients, tags,
                "https://es.openfoodfacts.org/producto/8410000000001", null);
    }

    private Fetcher counting(Optional<RawProduct> result) {
        return code -> { calls.incrementAndGet(); return result; };
    }

    private ResponseEntity<BarcodeResponse> get(BarcodeLookupController controller, String code) {
        return get(controller, code, "es");
    }

    private ResponseEntity<BarcodeResponse> get(BarcodeLookupController controller, String code, String lang) {
        return controller.lookup(code, lang, new MockHttpServletRequest());
    }

    @Test
    void cleanProductIsACandidateAndAvoidProductListsFlags() {
        ResponseEntity<BarcodeResponse> clean = get(controller(counting(Optional.of(product("Harina, mantequilla, azúcar.", List.of())))), "8410000000001");
        assertThat(clean.getStatusCode().value()).isEqualTo(200);
        assertThat(clean.getBody().found()).isTrue();
        assertThat(clean.getBody().verdict()).isEqualTo("clean_candidate");
        ResponseEntity<BarcodeResponse> avoid = get(controller(counting(Optional.of(product("Harina, aceite de palma, E-471", List.of())))), "8410000000001");
        assertThat(avoid.getBody().verdict()).isEqualTo("avoid");
        assertThat(avoid.getBody().flags()).hasSize(2);
        assertThat(avoid.getBody().matches()).containsExactly("aceite de palma", "E-471");
    }

    @Test
    void productWithoutIngredientsIsUnknown() {
        BarcodeResponse body = get(controller(counting(Optional.of(product("", List.of())))), "8410000000001").getBody();
        assertThat(body.found()).isTrue();
        assertThat(body.verdict()).isEqualTo("unknown");
        assertThat(body.ingredients()).isNull();
    }

    @Test
    void unknownCodeAnswers200WithFoundFalse() {
        ResponseEntity<BarcodeResponse> response = get(controller(counting(Optional.empty())), "9999999999999");
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().found()).isFalse();
        assertThat(response.getBody().verdict()).isEqualTo("unknown");
        assertThat(response.getBody().flags()).isEmpty();
    }

    @Test
    void badCodesAreRejectedWith400() {
        BarcodeLookupController controller = controller(counting(Optional.empty()));
        for (String code : new String[] {"123", "12345678901234567", "abc12345678", "8410000-0001", "8410000000001x"}) {
            assertThat(get(controller, code).getStatusCode().value()).as(code).isEqualTo(400);
        }
        assertThat(calls.get()).isZero();
    }

    @Test
    void crossSiteRequestsAreRejectedWith403() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(controller(counting(Optional.empty())).lookup("8410000000001", "es", request).getStatusCode().value()).isEqualTo(403);
        assertThat(calls.get()).isZero();
    }

    @Test
    void networkErrorsAnswer503AndAreNotCached() {
        AtomicInteger attempts = new AtomicInteger();
        BarcodeLookupController controller = controller(code -> {
            if (attempts.incrementAndGet() == 1) {
                throw new IOException("sin red");
            }
            return Optional.of(product("Leche", List.of()));
        });
        assertThat(get(controller, "8410000000001").getStatusCode().value()).isEqualTo(503);
        assertThat(get(controller, "8410000000001").getStatusCode().value()).isEqualTo(200);
    }

    @Test
    void cacheServesRepeatedCodesWithoutSpendingTheLimitOrTheNetwork() {
        BarcodeLookupController controller = controller(counting(Optional.of(product("Leche", List.of()))),
                new RateLimiter(1, Duration.ofHours(1), 100, 500, clock));
        assertThat(get(controller, "8410000000001").getStatusCode().value()).isEqualTo(200);
        for (int i = 0; i < 5; i++) {
            assertThat(get(controller, "8410000000001").getStatusCode().value()).isEqualTo(200);
        }
        assertThat(calls.get()).isEqualTo(1);
        assertThat(get(controller, "8410000000002").getStatusCode().value()).isEqualTo(429);
    }

    @Test
    void notFoundCodesAreCachedToo() {
        BarcodeLookupController controller = controller(counting(Optional.empty()));
        get(controller, "9999999999999");
        get(controller, "9999999999999");
        assertThat(calls.get()).isEqualTo(1);
    }

    @Test
    void cacheExpiresAfter24Hours() {
        BarcodeLookupController controller = controller(counting(Optional.of(product("Leche", List.of()))));
        get(controller, "8410000000001");
        now = now.plus(Duration.ofHours(25));
        get(controller, "8410000000001");
        assertThat(calls.get()).isEqualTo(2);
    }

    @Test
    void rateLimitAppliesToCacheMissesOnly() {
        BarcodeLookupController controller = controller(counting(Optional.empty()),
                new RateLimiter(2, Duration.ofHours(1), 100, 500, clock));
        assertThat(get(controller, "8410000000001").getStatusCode().value()).isEqualTo(200);
        assertThat(get(controller, "8410000000002").getStatusCode().value()).isEqualTo(200);
        assertThat(get(controller, "8410000000003").getStatusCode().value()).isEqualTo(429);
        assertThat(get(controller, "8410000000001").getStatusCode().value()).isEqualTo(200);
    }

    @Test
    void offReadsEnglishLabelsButOnlyOffersPhotosForTheScannedProduct() throws Exception {
        var json = JSON.readTree("""
                {"status":1,"product":{"code":"8414807518835","ingredients_text_es":" ",
                  "ingredients_text_en":"Milk, sunflower oil","ingredients_text":"Latte",
                  "image_ingredients_url":"https://images.openfoodfacts.org/images/products/841/480/751/8835/ingredients_es.15.400.jpg"}}
                """);
        String code = "8414807518835";
        assertThat(HttpFetcher.parseOff("8414807518836", json)).isEmpty();
        var fetcher = controller(c -> HttpFetcher.parseOff(c, json));
        var result = get(fetcher, code).getBody();
        assertThat(result.verdict()).isEqualTo("avoid");
        assertThat(result.labelImage()).isNull();
        var product = (ObjectNode) json.path("product");
        product.remove(List.of("ingredients_text_en", "ingredients_text"));
        result = get(controller(c -> HttpFetcher.parseOff(c, json)), code).getBody();
        assertThat(result.verdict()).isEqualTo("unknown");
        assertThat(result.labelImage()).endsWith("ingredients_es.15.400.jpg");
        product.put("image_ingredients_url", result.labelImage().replace("8835", "8836"));
        assertThat(HttpFetcher.parseOff(code, json).orElseThrow().labelImage()).isNull();
        product.put("image_ingredients_url", "https://example.org/images/products/8414807518835/ingredients_es.15.400.jpg");
        assertThat(HttpFetcher.parseOff(code, json).orElseThrow().labelImage()).isNull();
    }

    @Test
    void mercadonaNeedsAnExactEanAndDoesNotMixAdditivesFromAnotherSource() throws Exception {
        var fetcher = new HttpFetcher();
        String code = "8402001043611";
        assertThat(fetcher.mercadonaId(code, null)).isEqualTo("23816");
        assertThat(fetcher.mercadonaId("8480000101174", null)).isEqualTo("10117");
        assertThat(fetcher.mercadonaId("8402001999999", null)).isNull();
        assertThat(fetcher.mercadonaId("8410000000001", "https://tienda.mercadona.es/product/123/name")).isEqualTo("123");
        var json = JSON.readTree("""
                {"ean":"8402001043611", "display_name":"Mayonesa en sobres",
                 "nutrition_information":{"ingredients":"Aceite de gira<strong>sol</strong>, yema de HUEVO &amp; sal."}}
                """);
        var old = product(null, List.of("en:e407"));
        assertThat(HttpFetcher.parseMercadona("8402001043612", old, json)).isEmpty();
        var result = get(controller(c -> HttpFetcher.parseMercadona(c, old, json)), code).getBody();
        assertThat(result.ingredients()).isEqualTo("Aceite de girasol, yema de HUEVO & sal.");
        assertThat(result.matches()).containsExactly("Aceite de girasol");
    }

    @Test
    void reviewedLabelsRunOnlyTheCheckerWithoutFetchingLoggingOrCaching() {
        var app = loggingController(counting(Optional.empty()), new RateLimiter(10, Duration.ofHours(1), 20, clock));
        var http = new MockHttpServletRequest();
        var label = new ReviewedLabel("Leche, azúcar, goma guar.");
        assertThat(app.checkLabel(label, "es", http).getBody().matches()).containsExactly("goma guar");
        assertThat(app.checkLabel(label, "en", http).getBody().flags()).containsExactly("Carrageenan or thickening gums");
        assertThat(app.checkLabel(new ReviewedLabel("Milk, salt"), "es", http).getBody().verdict()).isEqualTo("clean_candidate");
        for (String invalid : List.of("  ", "!!! 123", "x".repeat(3001))) {
            assertThat(app.checkLabel(new ReviewedLabel(invalid), "es", http).getStatusCode().value()).isEqualTo(400);
        }
        http.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(app.checkLabel(label, "es", http).getStatusCode().value()).isEqualTo(403);
        assertThat(scans).isEmpty();
        assertThat(calls.get()).isZero();
    }

    @Test
    void mercadonaHacendadoCodesUseTheFallbackFetcher() {
        Fetcher fetcher = code -> Optional.of(new RawProduct("Nata fresca", "Hacendado", "Mercadona", "200 ml",
                "Nata pasterizada.", List.of(), null, "https://tienda.mercadona.es/product/10117/nata"));
        BarcodeResponse body = get(controller(fetcher), "8480000101174").getBody();
        assertThat(body.store()).isEqualTo("Mercadona");
        assertThat(body.storeUrl()).contains("mercadona.es");
        assertThat(body.verdict()).isEqualTo("clean_candidate");
    }

    private final List<String[]> scans = new ArrayList<>();

    private BarcodeLookupController loggingController(Fetcher fetcher, RateLimiter logLimiter) {
        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.9");
        GeoLocator geo = mock(GeoLocator.class);
        when(geo.country(any())).thenReturn("España");
        return new BarcodeLookupController(fetcher, clientInfo, new RateLimiter(30, Duration.ofHours(1), 100, 500, clock), clock,
                (code, source, verdict, name, brand, store, country) -> scans.add(new String[] {code, source, verdict, name, brand, store, country}),
                geo, logLimiter);
    }

    @Test
    void lookupsAreLoggedOnCacheMissAndCacheHit() {
        BarcodeLookupController clean = loggingController(counting(Optional.of(product("Harina, mantequilla, azúcar.", List.of()))),
                new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock));
        get(clean, "8410000000001");
        get(clean, "8410000000001");
        assertThat(scans).hasSize(2);
        assertThat(scans.get(0)).containsExactly("8410000000001", "lookup", "clean_candidate", "Galletas", "Marca", "Súper", "España");
        assertThat(scans.get(1)[2]).isEqualTo("clean_candidate");

        scans.clear();
        get(loggingController(counting(Optional.of(product("Aceite de girasol, harina.", List.of()))), new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock)), "8410000000002");
        assertThat(scans.get(0)[2]).isEqualTo("avoid");

        scans.clear();
        get(loggingController(counting(Optional.empty()), new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock)), "8410000000003");
        assertThat(scans.get(0)[2]).isEqualTo("not_found");

        scans.clear();
        BarcodeResponse noIngredients = get(loggingController(counting(Optional.of(product("", List.of()))), new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock)), "8410000000004").getBody();
        assertThat(scans.get(0)[2]).isEqualTo(noIngredients.verdict());
    }

    @Test
    void catalogHitsAreLoggedAndValidated() {
        BarcodeLookupController controller = loggingController(counting(Optional.empty()), new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock));
        MockHttpServletRequest http = new MockHttpServletRequest();
        assertThat(controller.catalogHit(new BarcodeLookupController.CatalogHit("8410297132209", " Mantequilla ", "CLA", "BM"), http)
                .getStatusCode().value()).isEqualTo(204);
        assertThat(scans.get(0)).containsExactly("8410297132209", "catalog", "in_catalog", "Mantequilla", "CLA", "BM", "España");
        assertThat(controller.catalogHit(new BarcodeLookupController.CatalogHit("abc", "x", null, null), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.catalogHit(null, http).getStatusCode().value()).isEqualTo(400);
        MockHttpServletRequest crossSite = new MockHttpServletRequest();
        crossSite.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(controller.catalogHit(new BarcodeLookupController.CatalogHit("8410297132209", "x", null, null), crossSite).getStatusCode().value()).isEqualTo(403);
        assertThat(scans).hasSize(1);
    }

    @Test
    void loggingHasItsOwnLimitAndNeverBlocksTheAnswer() {
        BarcodeLookupController controller = loggingController(counting(Optional.empty()), new RateLimiter(1, Duration.ofHours(1), 200, 2000, clock));
        assertThat(get(controller, "8410000000005").getStatusCode().value()).isEqualTo(200);
        assertThat(get(controller, "8410000000006").getStatusCode().value()).isEqualTo(200);
        assertThat(scans).hasSize(1);
    }

    @Test
    void productWithNameButWithoutIngredientsIsFoundAsUnknown() {
        RawProduct noIngredients = new RawProduct("Leche entera Hacendado", "Hacendado", "Mercadona", null, null, List.of(), null,
                "https://tienda.mercadona.es/product/1234/leche");
        BarcodeResponse response = get(controller(counting(Optional.of(noIngredients))), "8480000012345").getBody();
        assertThat(response.found()).isTrue();
        assertThat(response.name()).isEqualTo("Leche entera Hacendado");
        assertThat(response.verdict()).isEqualTo("unknown");
        assertThat(response.ingredients()).isNull();
    }

    private static final class MemoryWebCache implements WebCache {
        final Map<String, Optional<RawProduct>> rows = new HashMap<>();
        int used;

        @Override public Optional<Optional<RawProduct>> get(String code) { return Optional.ofNullable(rows.get(code)); }
        @Override public boolean reserveSearch() { return used++ < BarcodeLookupController.MONTHLY_WEB_LIMIT; }
        @Override public void put(String code, Optional<RawProduct> result) { rows.put(code, result); }
    }

    private final AtomicInteger webCalls = new AtomicInteger();

    private BarcodeLookupController webController(WebSearch search, WebCache cache) {
        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.9");
        return new BarcodeLookupController(code -> Optional.empty(), clientInfo, new RateLimiter(30, Duration.ofHours(1), 100, 500, clock), clock,
                (code, source, verdict, name, brand, store, country) -> scans.add(new String[] {code, source, verdict, name, brand, store, country}),
                null, new RateLimiter(60, Duration.ofHours(1), 200, 2000, clock), search, cache);
    }

    private static RawProduct webProduct() {
        return new RawProduct("Cecina de vacuno", null, "Carrefour", null, null, List.of(), null, "https://www.carrefour.es/supermercado/cecina/R-1");
    }

    @Test
    void serpApiResponseIsParsedCleaningTitleAndDetectingStore() throws Exception {
        String json = """
                {"search_information": {"organic_results_state": "Results for exact spelling"}, "organic_results": [
                  {"title": "EAN 8431876128086", "link": "https://example.com/ean"},
                  {"title": "Cecina loncheada 150 g | Carrefour", "link": "https://www.carrefour.es/supermercado/cecina/R-1"},
                  {"title": "Otro - Consum", "link": "https://tienda.consum.es/x"}]}
                """;
        RawProduct product = BarcodeLookupController.parseSerpApiResponse("8431876128086", JSON.readTree(json)).orElseThrow();
        assertThat(product.name()).isEqualTo("Cecina loncheada 150 g");
        assertThat(product.store()).isEqualTo("Carrefour");
        assertThat(product.storeUrl()).contains("carrefour.es");
        assertThat(BarcodeLookupController.cleanWebTitle("Leche entera - Consum", "8410000000001")).isEqualTo("Leche entera");
        assertThat(BarcodeLookupController.cleanWebTitle("8410000000001 Aceite de oliva | El Corte Inglés", "8410000000001")).isEqualTo("Aceite de oliva");
        assertThat(BarcodeLookupController.cleanWebTitle("Código de barras 8410000000001", "8410000000001")).isNull();
        assertThat(BarcodeLookupController.cleanWebTitle("8410000000001", "8410000000001")).isNull();
        assertThat(BarcodeLookupController.parseSerpApiResponse("8410000000001", JSON.readTree("{\"organic_results\": []}"))).isEmpty();
    }

    @Test
    void shoppingResultsAreUsedWhenOrganicHasNothingUseful() throws Exception {
        String json = "{\"search_information\": {\"organic_results_state\": \"Results for exact spelling\"}, \"organic_results\": [{\"title\": \"EAN\", \"link\": \"https://x.com\"}], \"shopping_results\": [{\"title\": \"Yogur natural\", \"link\": \"https://www.dia.es/p/1\"}]}";
        RawProduct product = BarcodeLookupController.parseSerpApiResponse("8410000000001", JSON.readTree(json)).orElseThrow();
        assertThat(product.name()).isEqualTo("Yogur natural");
        assertThat(product.store()).isEqualTo("Dia");
    }

    @Test
    void webSearchIdentifiesUnknownCodeAndSecondLookupReadsTheCache() {
        MemoryWebCache cache = new MemoryWebCache();
        WebSearch search = code -> { webCalls.incrementAndGet(); return Optional.of(webProduct()); };
        BarcodeResponse first = get(webController(search, cache), "8431876128086").getBody();
        assertThat(first.found()).isTrue();
        assertThat(first.verdict()).isEqualTo("unknown");
        assertThat(first.name()).isEqualTo("Cecina de vacuno");
        assertThat(first.store()).isEqualTo("Carrefour");
        assertThat(first.storeUrl()).contains("carrefour.es");
        assertThat(scans.get(0)).containsExactly("8431876128086", "lookup", "unknown", "Cecina de vacuno", null, "Carrefour", null);
        BarcodeResponse second = get(webController(search, cache), "8431876128086").getBody();
        assertThat(second.name()).isEqualTo("Cecina de vacuno");
        assertThat(webCalls.get()).isEqualTo(1);
    }

    @Test
    void webSearchMissIsCachedAndNeverRepeated() {
        MemoryWebCache cache = new MemoryWebCache();
        WebSearch search = code -> { webCalls.incrementAndGet(); return Optional.empty(); };
        assertThat(get(webController(search, cache), "8431876128086").getBody().found()).isFalse();
        assertThat(get(webController(search, cache), "8431876128086").getBody().found()).isFalse();
        assertThat(webCalls.get()).isEqualTo(1);
        assertThat(cache.rows.get("8431876128086")).isEmpty();
    }

    @Test
    void webSearchIsSkippedOnceTheMonthlyQuotaIsUsed() {
        MemoryWebCache cache = new MemoryWebCache();
        cache.used = BarcodeLookupController.MONTHLY_WEB_LIMIT;
        WebSearch search = code -> { webCalls.incrementAndGet(); return Optional.of(webProduct()); };
        assertThat(get(webController(search, cache), "8431876128086").getBody().found()).isFalse();
        assertThat(webCalls.get()).isZero();
        assertThat(cache.rows).isEmpty();
    }

    @Test
    void webSearchFailureIsNotCachedSoItCanBeRetried() {
        MemoryWebCache cache = new MemoryWebCache();
        WebSearch search = code -> {
            if (webCalls.incrementAndGet() == 1) throw new IOException("HTTP 429 en SerpApi");
            return Optional.of(webProduct());
        };
        BarcodeLookupController controller = webController(search, cache);
        ResponseEntity<BarcodeResponse> response = get(controller, "8431876128086");
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().found()).isFalse();
        assertThat(cache.rows).isEmpty();
        assertThat(get(controller, "8431876128086").getBody().found()).isTrue();
        assertThat(webCalls.get()).isEqualTo(2);
    }

    @Test
    void withoutWebSearchBehaviourIsUnchanged() {
        BarcodeResponse response = get(webController(null, new MemoryWebCache()), "8431876128086").getBody();
        assertThat(response.found()).isFalse();
    }

    @Test
    void malformedOffStoresAreCleaned() {
        assertThat(BarcodeLookupController.cleanStore("[{&quot;value&quot;:&quot;Mercadona&quot;}]")).isEqualTo("Mercadona");
        assertThat(BarcodeLookupController.cleanStore("[{\"value\":\"Mercadona\"}]")).isEqualTo("Mercadona");
        assertThat(BarcodeLookupController.cleanStore("[basura")).isNull();
        assertThat(BarcodeLookupController.cleanStore("Carrefour, Dia")).isEqualTo("Carrefour, Dia");
        assertThat(BarcodeLookupController.cleanStore("  ")).isNull();
    }

    private static Optional<RawProduct> parse(String code, String json) throws Exception {
        return BarcodeLookupController.parseSerpApiResponse(code, JSON.readTree(json));
    }

    @Test
    void storeNameOnlyResultFromFuzzyGoogleMatchIsRejected() throws Exception {
        String json = """
                {"search_information": {"organic_results_state": "Results for exact spelling"},
                 "organic_results": [{"title": "Makro", "source": "Makro España",
                   "link": "https://tienda.makro.es/shop/pv/BTY-X999/Aro-cuchara-cafe-verona"}]}
                """;
        assertThat(parse("8422414021686", json)).isEmpty();
        String withoutState = json.replace("\"search_information\": {\"organic_results_state\": \"Results for exact spelling\"},", "");
        assertThat(parse("8422414021686", withoutState)).isEmpty();
    }

    @Test
    void googleWithoutQuotesOrSpellingFixIsRejected() throws Exception {
        String item = "\"organic_results\": [{\"title\": \"Leche entera bio 1L | Carrefour\", \"snippet\": \"EAN 8414807557612\", \"link\": \"https://www.carrefour.es/p/1\"}]";
        assertThat(parse("8414807557612", "{\"search_information\": {\"organic_results_state\": \"Results for query without quotes\"}, " + item + "}")).isEmpty();
        assertThat(parse("8414807557612", "{\"search_information\": {\"organic_results_state\": \"Fully empty\"}, " + item + "}")).isEmpty();
        assertThat(parse("8414807557612", "{\"search_information\": {\"spelling_fix\": \"8414807557613\"}, " + item + "}")).isEmpty();
        assertThat(parse("8414807557612", "{\"search_information\": {\"showing_results_for\": \"otra cosa\"}, " + item + "}")).isEmpty();
    }

    @Test
    void domainOnlyTitleIsSkippedInFavourOfARealProduct() throws Exception {
        String json = """
                {"organic_results": [
                  {"title": "Carrefour", "snippet": "EAN 8414807557612", "link": "https://www.carrefour.es/"},
                  {"title": "Batido de cacao 1L | Alcampo", "snippet": "8414807557612", "link": "https://www.alcampo.es/compra-online/batido"}]}
                """;
        RawProduct product = parse("8414807557612", json).orElseThrow();
        assertThat(product.name()).isEqualTo("Batido de cacao 1L");
        assertThat(product.store()).isEqualTo("Alcampo");
    }

    @Test
    void exactResultOrCodeInTheItemIdentifiesTheProduct() throws Exception {
        String exact = """
                {"search_information": {"organic_results_state": "Results for exact spelling"},
                 "organic_results": [{"title": "Leche entera bio 1L | Carrefour", "link": "https://www.carrefour.es/p/leche"}]}
                """;
        RawProduct product = parse("8414807557612", exact).orElseThrow();
        assertThat(product.name()).isEqualTo("Leche entera bio 1L");
        assertThat(product.store()).isEqualTo("Carrefour");
        String byCode = "{\"organic_results\": [{\"title\": \"Leche entera bio 1L - Consum\", \"link\": \"https://tienda.consum.es/p/8414807557612\"}]}";
        assertThat(parse("8414807557612", byCode).orElseThrow().store()).isEqualTo("Consum");
        String noEvidence = "{\"organic_results\": [{\"title\": \"Leche entera bio 1L - Consum\", \"link\": \"https://tienda.consum.es/p/leche\"}]}";
        assertThat(parse("8414807557612", noEvidence)).isEmpty();
    }

    @Test
    void englishLocaleLocalizesFlagsIsolatesCachePrefersUsOffAndDetectsUsStores() throws Exception {
        BarcodeLookupController controller = controller(counting(Optional.of(product("Water, canola oil", List.of()))));
        BarcodeResponse es = get(controller, "001111000001", "es").getBody();
        BarcodeResponse en = get(controller, "001111000001", "en").getBody();
        assertThat(es.flags()).containsExactly("Aceite de semillas o palma");
        assertThat(en.flags()).containsExactly("Seed oil or palm oil");
        assertThat(calls.get()).isEqualTo(2);

        var usJson = JSON.readTree("""
                {"status":1,"product":{"code":"001111000001","product_name_es":"Nombre ES",
                  "product_name_en":"Organic Butter","ingredients_text_es":"Mantequilla ES",
                  "ingredients_text_en":"Pasteurized cream, salt","brands":"Kroger"}}
                """);
        RawProduct us = HttpFetcher.parseOff("001111000001", usJson, true).orElseThrow();
        assertThat(us.name()).isEqualTo("Organic Butter");
        assertThat(us.ingredients()).isEqualTo("Pasteurized cream, salt");
        assertThat(us.offUrl()).isEqualTo("https://us.openfoodfacts.org/product/001111000001");

        assertThat(BarcodeLookupController.storeOf("https://www.walmart.com/ip/1")).isEqualTo("Walmart");
        assertThat(BarcodeLookupController.storeOf("https://www.target.com/p/1")).isEqualTo("Target");
        assertThat(BarcodeLookupController.storeOf("https://www.kroger.com/p/1")).isEqualTo("Kroger");
    }
}
