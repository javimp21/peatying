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
import java.util.concurrent.atomic.AtomicInteger;

import com.ragpeat.web.BarcodeLookupController.BarcodeResponse;
import com.ragpeat.web.BarcodeLookupController.Fetcher;
import com.ragpeat.web.BarcodeLookupController.RawProduct;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

class BarcodeLookupControllerTest {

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
        return controller.lookup(code, new MockHttpServletRequest());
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
        assertThat(controller(counting(Optional.empty())).lookup("8410000000001", request).getStatusCode().value()).isEqualTo(403);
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
    void mercadonaHacendadoCodesUseTheFallbackFetcher() {
        Fetcher fetcher = code -> Optional.of(new RawProduct("Nata fresca", "Hacendado", "Mercadona", "200 ml",
                "Nata pasterizada.", List.of(), null, "https://tienda.mercadona.es/product/10117/nata"));
        BarcodeResponse body = get(controller(fetcher), "8480000101174").getBody();
        assertThat(body.store()).isEqualTo("Mercadona");
        assertThat(body.storeUrl()).contains("mercadona.es");
        assertThat(body.verdict()).isEqualTo("clean_candidate");
    }
}
