package com.ragpeat.topics;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import com.ragpeat.topics.TopicsCommand.Page;
import com.ragpeat.topics.TopicsCommand.Topic;
import org.junit.jupiter.api.Test;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

class TopicPageRendererTest {

    private final JsonMapper json = JsonMapper.builder().build();

    private static Page page(String slug, String title) {
        return new Page(slug, slug, title, "¿Pregunta?", "Descripción", "Intro", List.of(), List.of(), List.of());
    }

    @Test
    void foodTopicsOfferALocalizedScanAndKeepTheChatButUnrelatedTopicsDoNotPromoteShopping() {
        var renderer = new TopicPageRenderer(json);
        String es = renderer.page(page("aceites-vegetales", "Aceites"), TopicPageRenderer.ES, null, List.of());
        String en = renderer.page(page("vegetable-oils", "Oils"), TopicPageRenderer.EN, null, List.of());
        assertThat(es).containsOnlyOnce("href=\"/productos?escanear=1\"").containsOnlyOnce("class=\"topic-ask\"")
                .contains("aceites de semillas");
        assertThat(en).containsOnlyOnce("href=\"/en/products?scan=1\"").containsOnlyOnce("class=\"topic-ask\"")
                .contains("seed oils");
        assertThat(renderer.page(page("aspirina", "Aspirina"), TopicPageRenderer.ES, null, List.of()))
                .doesNotContain("scan-callout").contains("class=\"topic-ask\"");
    }

    @Test
    void rerenderPreservesShoppingGuideDiscovery() {
        var renderer = new TopicPageRenderer(json);
        assertThat(renderer.index(List.of(), TopicPageRenderer.ES, "/en/topics"))
                .contains("href=\"/productos\"", "hreflang=\"x-default\" href=\"https://peatying.com/temas\"");
        assertThat(renderer.index(List.of(), TopicPageRenderer.EN, "/temas"))
                .contains("href=\"/en/products\"", "hreflang=\"x-default\" href=\"https://peatying.com/temas\"");
        assertThat(renderer.page(page("sal", "Sal"), TopicPageRenderer.EN, "/temas/sal", List.of()))
                .contains("hreflang=\"x-default\" href=\"https://peatying.com/temas/sal\"");
        assertThat(renderer.sitemap(List.of(), List.of()))
                .contains("https://peatying.com/en/products</loc>", "https://peatying.com/productos</loc>");
    }

    @Test
    void laPaginaEnlazaASusTemasRelacionados_yCuentaLaVisita() {
        String html = new TopicPageRenderer(json).page(page("azucar", "Ray Peat y el azúcar"), TopicPageRenderer.ES, null,
                List.of(page("dieta", "La dieta de Ray Peat")));

        assertThat(html).contains("<h2>Temas relacionados</h2>")
                .contains("<a href=\"/temas/dieta\">La dieta de Ray Peat</a>")
                .contains("<script src=\"/visit.js\"></script>");
    }

    @Test
    void sinRelacionados_noSalePuntoVacio() {
        String html = new TopicPageRenderer(json).page(page("azucar", "Ray Peat y el azúcar"), TopicPageRenderer.EN, null, List.of());

        assertThat(html).doesNotContain("Related topics");
    }

    @Test
    void cadaTemaEnlazaATemasQueExisten_yNingunoSeQuedaSinEnlacesEntrantes() {
        List<Topic> topics = json.readValue(Path.of("topics", "topics.json").toFile(), new TypeReference<List<Topic>>() {});
        Set<String> slugs = new HashSet<>(topics.stream().map(Topic::slug).toList());
        Set<String> linked = new HashSet<>();

        for (Topic topic : topics) {
            assertThat(topic.related()).as(topic.slug()).isNotEmpty().doesNotContain(topic.slug()).doesNotHaveDuplicates();
            assertThat(slugs).as(topic.slug()).containsAll(topic.related());
            linked.addAll(topic.related());
        }

        assertThat(linked).isEqualTo(slugs);
    }
}
