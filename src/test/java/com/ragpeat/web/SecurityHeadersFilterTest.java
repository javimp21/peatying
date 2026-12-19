package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class SecurityHeadersFilterTest {

    private String cspFor(String uri) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        new SecurityHeadersFilter().doFilter(new MockHttpServletRequest("GET", uri), response, new MockFilterChain());
        return response.getHeader("Content-Security-Policy");
    }

    private String permissionsFor(String uri) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        new SecurityHeadersFilter().doFilter(new MockHttpServletRequest("GET", uri), response, new MockFilterChain());
        return response.getHeader("Permissions-Policy");
    }

    @Test
    void strictPolicyEverywhereExceptTheShop() throws Exception {
        assertThat(cspFor("/")).isEqualTo(SecurityHeadersFilter.CSP).contains("img-src 'self' data:;")
                .doesNotContain("openfoodfacts", "aktiosdigitalservices", "eroski", "capraboacasa", "media-amazon", "scene7", "alcampo", "ahorramas");
        assertThat(cspFor("/temas/sal")).isEqualTo(SecurityHeadersFilter.CSP);
    }

    @Test
    void onlyShopCanFetchOffLabelsAndOnlyOcrWorkerCanCompileWasm() throws Exception {
        for (String uri : new String[] {"/productos", "/productos/", "/productos.html", "/en/products", "/en/products.html"}) {
            assertThat(cspFor(uri)).isEqualTo(SecurityHeadersFilter.CSP_SHOP)
                    .contains("img-src 'self' data:;", "connect-src 'self' https://images.openfoodfacts.org;")
                    .doesNotContain("wasm-unsafe-eval", "'unsafe-eval'", "blob:");
        }
        assertThat(cspFor("/vendor/ocr/worker.min.js")).contains("'wasm-unsafe-eval'").doesNotContain("openfoodfacts");
        assertThat(cspFor("/vendor/zxing.min.js")).doesNotContain("wasm-unsafe-eval");
    }

    @Test
    void cameraIsAllowedOnlyOnTheShop() throws Exception {
        for (String uri : new String[] {"/productos", "/productos/", "/productos.html", "/en/products", "/en/products/", "/en/products.html"}) {
            assertThat(permissionsFor(uri)).contains("camera=(self)");
        }
        for (String uri : new String[] {"/", "/temas/sal"}) {
            assertThat(permissionsFor(uri)).contains("camera=()").doesNotContain("camera=(self)");
        }
    }

    @Test
    void mcpAndAdminResponsesAreNotCached() throws Exception {
        for (String uri : new String[] {"/mcp", "/mcp/", "/api/admin/summary"}) {
            MockHttpServletResponse response = new MockHttpServletResponse();
            new SecurityHeadersFilter().doFilter(new MockHttpServletRequest("POST", uri), response, new MockFilterChain());
            assertThat(response.getHeader("Cache-Control")).as(uri).isEqualTo("no-store");
        }
    }

    @Test
    void filterRunsAtHighestPrecedence() {
        Order order = SecurityHeadersFilter.class.getAnnotation(Order.class);
        assertThat(order).isNotNull();
        assertThat(order.value()).isEqualTo(Ordered.HIGHEST_PRECEDENCE);
    }
}
