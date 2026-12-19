package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;

import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class MarkdownPagesTest {

    @Test
    void onlyAgentsThatPreferMarkdownGetIt() {
        assertThat(MarkdownPages.wantsMarkdown("text/markdown")).isTrue();
        assertThat(MarkdownPages.wantsMarkdown("text/markdown, text/html;q=0.8")).isTrue();
        assertThat(MarkdownPages.wantsMarkdown("text/html,application/xhtml+xml,*/*;q=0.8")).isFalse();
        assertThat(MarkdownPages.wantsMarkdown("text/html, text/markdown;q=0.5")).isFalse();
        assertThat(MarkdownPages.wantsMarkdown("*/*")).isFalse();
        assertThat(MarkdownPages.wantsMarkdown(null)).isFalse();
        assertThat(MarkdownPages.wantsMarkdown("text/markdown;;;q=x")).isFalse();
    }

    @Test
    void mapsPublicPagesOnly() {
        assertThat(MarkdownPages.source("/")).isEqualTo("static/md/index.md");
        assertThat(MarkdownPages.source(MarkdownPages.normalize("/en/"))).isEqualTo("static/md/en.md");
        assertThat(MarkdownPages.source("/productos")).isEqualTo("static/productos.html");
        assertThat(MarkdownPages.source("/en/products")).isEqualTo("static/en/products.html");
        assertThat(MarkdownPages.source("/temas/sal")).isEqualTo("static/temas/sal.html");
        assertThat(MarkdownPages.source("/privacy")).isEqualTo("static/en/privacy.html");
        assertThat(MarkdownPages.source("/en/topics/salt")).isEqualTo("static/en/topics/salt.html");
        assertThat(MarkdownPages.source("/temas/../panel")).isNull();
        assertThat(MarkdownPages.source("/panel")).isNull();
    }

    @Test
    void convertsTheMainContent() {
        String html = """
                <html><head><title>T</title></head><body><nav>menu</nav><main>
                <h1>Ray Peat y la sal</h1>
                <p>Sal <a class="topic-cite" href="#fuente-1">1</a> y <strong>sodio</strong>. <a href="/temas">Temas</a></p>
                <ol><li><a href="https://raypeat.com/a.shtml">Salt</a> <span>artículo</span></li></ol>
                <script>alert(1)</script></main></body></html>
                """;
        String md = MarkdownPages.fromHtml(html, "/temas/sal");
        assertThat(md).startsWith("# Ray Peat y la sal\n\nSal [1] y **sodio**. [Temas](https://peatying.com/temas)");
        assertThat(md).contains("1. [Salt](https://raypeat.com/a.shtml) artículo");
        assertThat(md).doesNotContain("menu").doesNotContain("alert");
        assertThat(md).endsWith("Web page: https://peatying.com/temas/sal\n");
    }

    @Test
    void foodTopicsKeepTheirScannerDeepLinksWithoutJavascript() throws Exception {
        for (String path : new String[]{"/temas/aceites-vegetales", "/en/topics/vegetable-oils"}) {
            String html = new ClassPathResource(MarkdownPages.source(path)).getContentAsString(StandardCharsets.UTF_8);
            String link = path.startsWith("/en/") ? "[Scan a product](https://peatying.com/en/products?scan=1)"
                    : "[Escanear un producto](https://peatying.com/productos?escanear=1)";
            assertThat(MarkdownPages.fromHtml(html, path)).containsOnlyOnce(link);
        }
    }

    @Test
    void keepsEachRealFaqAnswerWithItsCitationsInBothLanguages() throws Exception {
        var resolver = new PathMatchingResourcePatternResolver();
        for (String folder : new String[]{"temas", "en/topics"}) {
            int count = 0;
            for (var resource : resolver.getResources("classpath:static/" + folder + "/*.html")) {
                String html = resource.getContentAsString(StandardCharsets.UTF_8);
                String md = MarkdownPages.fromHtml(html, "/" + folder + "/" + resource.getFilename());
                for (var answer : Jsoup.parse(html).select(".topic-faq dd")) {
                    String question = answer.previousElementSibling().text();
                    for (var link : answer.select("a.topic-cite")) link.text("[" + link.text() + "]");
                    assertThat(md.contains("### " + question + "\n\n" + answer.text()))
                            .as("%s: %s", resource.getFilename(), question).isTrue();
                    count++;
                }
            }
            assertThat(count).isGreaterThan(0);
        }
    }

    @Test
    void shopCatalogBecomesMarkdownWithCategoriesLinksAndLevels() {
        String json = """
                {"stores":["Mercadona","Dia"],"categories":[
                 {"id":"leche-yogur","name":"Yogur y kéfir","discard_summary":"Descartamos gomas.","products":[
                  {"name":"Yogur natural","stores":["Dia"],"quantity":"500 g","tier":"limpio","matiz":null},
                  {"name":"Kéfir","stores":["Mercadona","Dia"],"quantity":"","tier":"con_matiz","matiz":"Lleva aromas"}]},
                 {"id":"libros","name":"Libros","discard_summary":"","products":[
                  {"name":"Un libro","stores":["raypeat.com"],"quantity":"","tier":"limpio","matiz":null}]}]}
                """;
        String md = MarkdownPages.shopCatalogMarkdown(json);
        assertThat(md).startsWith("# Guía de compra: supermercados de España");
        assertThat(md).contains("3 productos en 2 categorías de 2 supermercados");
        assertThat(md).contains("## Yogur y kéfir (2)", "https://peatying.com/productos?cat=leche-yogur", "Descartamos gomas.");
        assertThat(md).contains("- **Yogur natural** (Dia · 500 g) — Limpio");
        assertThat(md).contains("- **Kéfir** (Mercadona, Dia) — Con matiz: Lleva aromas");
        assertThat(md).contains("- **Un libro** (raypeat.com)\n").doesNotContain("Un libro** (raypeat.com) —");
        assertThat(md).endsWith("---\nWeb page: https://peatying.com/productos\n");
    }

    @Test
    void usGuideDoesNotAttributeEveryPackSizeToEveryStore() {
        String md = MarkdownPages.shopCatalogMarkdown("""
                {"country":{"code":"us"},"categories":[{"id":"leche-yogur","name":"Yogurt","products":[
                  {"name":"Plain yogurt","tier":"limpio","quantity":"32 oz","stores":["Target","Harris Teeter"],
                   "variants":[{"quantity":"32 oz","label":"32 oz","stores":["Target"]},
                               {"quantity":"5.3 oz","label":"5.3 oz","stores":["Harris Teeter"],
                                "store_observations":{"Harris Teeter":{"date":"2026-11-18"}}}]}
                ]}]}
                """);
        assertThat(md).contains("Plain yogurt** (Target · 32 oz; Harris Teeter (seen 2026-11-18, current stock unknown) · 5.3 oz)")
                .doesNotContain("Harris Teeter · 32 oz");
    }

    @Test
    void spanishGuideFormatsStoreObservationsAndVariantsInSpanish() {
        String md = MarkdownPages.shopCatalogMarkdown("""
                {"country":{"code":"es"},"categories":[{"id":"lacteos","name":"Lácteos","products":[
                  {"name":"Kéfir","tier":"limpio","quantity":"500 g","stores":["Mercadona","Consum"],
                   "variants":[{"quantity":"500 g","label":"500 g","stores":["Mercadona"]},
                               {"quantity":"250 g","label":"250 g","stores":["Consum"],
                                "store_observations":{"Consum":{"date":"2026-12-01"}}}]}
                ]}]}
                """);
        assertThat(md).contains("Kéfir** (Mercadona · 500 g; Consum (visto 2026-12-01, stock actual desconocido) · 250 g)");
    }

    @Test
    void servesHeadRequestForLlmsTxt() throws Exception {
        var pages = new MarkdownPages();
        var request = new MockHttpServletRequest("HEAD", "/llms.txt");
        var response = new MockHttpServletResponse();
        pages.doFilter(request, response, new MockFilterChain());
        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(response.getContentAsString()).isEmpty();
    }

    @Test
    void realShopCatalogIsRenderedForAgents() throws Exception {
        var pages = new MarkdownPages();
        String md = guide(pages, "/productos");
        assertThat(md).contains("## Carnes bio y sin sulfitos", "## Yogur, kéfir, batidos y sin lactosa",
                "Batido de chocolate 100 % Natural", "https://peatying.com/productos?cat=carnes",
                "https://peatying.com/productos?cat=leche-yogur");
        assertThat(md).contains("https://peatying.com/productos?escanear=1");
        String en = guide(pages, "/en/products");
        assertThat(en).contains("United States", "Costco", "Target", "Walmart",
                "## Cream & butter", "We exclude creams", "https://peatying.com/en/products?scan=1",
                "https://peatying.com/en/products?cat=leche-yogur", "Minor caveat")
                .doesNotContain("https://peatying.com/productos?", "Descartamos", "Mercadona", "Hacendado")
                .endsWith("Web page: https://peatying.com/en/products\n");
    }

    private String guide(MarkdownPages pages, String path) throws Exception {
        var request = new MockHttpServletRequest("GET", path);
        request.addHeader("Accept", "text/markdown");
        var response = new MockHttpServletResponse();
        pages.doFilter(request, response, new MockFilterChain());
        return response.getContentAsString(StandardCharsets.UTF_8);
    }
}
