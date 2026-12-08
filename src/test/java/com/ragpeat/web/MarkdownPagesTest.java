package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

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
    void realShopCatalogIsRenderedForAgents() throws Exception {
        String json = new String(new org.springframework.core.io.ClassPathResource("static/productos/catalogo-es.json")
                .getContentAsByteArray(), java.nio.charset.StandardCharsets.UTF_8);
        String md = MarkdownPages.shopCatalogMarkdown(json);
        assertThat(md).contains("## Carnes, colágeno y cordero", "## Pescados y mariscos", "## Yogur, kéfir, batidos y sin lactosa",
                "Batido de chocolate 100 % Natural", "https://peatying.com/productos?cat=carnes",
                "https://peatying.com/productos?cat=leche-yogur");
    }
}
