package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class VisitControllerTest {

    @Test
    void guardaSoloElDominio_sinLaDireccionCompleta() {
        assertThat(VisitController.referrerHost("https://www.google.com/search?q=ray+peat+azucar")).isEqualTo("google.com");
        assertThat(VisitController.referrerHost("https://t.co/AbC123")).isEqualTo("t.co");
        assertThat(VisitController.referrerHost("https://L.Instagram.com/?u=x")).isEqualTo("l.instagram.com");
    }

    @Test
    void directoOInvalidoONuestraPropiaWeb_esNull() {
        assertThat(VisitController.referrerHost(null)).isNull();
        assertThat(VisitController.referrerHost("")).isNull();
        assertThat(VisitController.referrerHost("no es una url")).isNull();
        assertThat(VisitController.referrerHost("https://peatying.com/about")).isNull();
        assertThat(VisitController.referrerHost("http://localhost:8080/")).isNull();
    }

    @Test
    void laMarcaDelEnlace_mandaSobreElReferrer() {
        assertThat(VisitController.origin(new VisitController.VisitRequest("", "reddit", null))).isEqualTo("reddit");
        assertThat(VisitController.origin(new VisitController.VisitRequest("https://www.reddit.com/", " Reddit ", null))).isEqualTo("reddit");
    }

    @Test
    void marcaRaraOVacia_seUsaElReferrer() {
        assertThat(VisitController.origin(new VisitController.VisitRequest("https://www.google.com/", "<script>", "<script>"))).isEqualTo("google.com");
        assertThat(VisitController.origin(new VisitController.VisitRequest("https://www.google.com/", "x".repeat(31), "x".repeat(31)))).isEqualTo("google.com");
        assertThat(VisitController.origin(new VisitController.VisitRequest("", null, null))).isNull();
        assertThat(VisitController.origin(null)).isNull();
    }

    @Test
    void laMarcaDeChatGpt_seVeAunqueLaAppNoDigaElOrigen_peroLaNuestraManda() {
        assertThat(VisitController.origin(new VisitController.VisitRequest("", null, "chatgpt.com"))).isEqualTo("chatgpt.com");
        assertThat(VisitController.origin(new VisitController.VisitRequest("https://www.google.com/", null, " ChatGPT.com "))).isEqualTo("chatgpt.com");
        assertThat(VisitController.origin(new VisitController.VisitRequest("", "reddit", "chatgpt.com"))).isEqualTo("reddit");
    }

    @Test
    void sectionOf_clasificaLasRutas() {
        assertThat(VisitController.sectionOf("/")).isEqualTo("chat");
        assertThat(VisitController.sectionOf("/index.html")).isEqualTo("chat");
        assertThat(VisitController.sectionOf("/en")).isEqualTo("chat");
        assertThat(VisitController.sectionOf("/EN/")).isEqualTo("chat");
        assertThat(VisitController.sectionOf("/productos")).isEqualTo("productos");
        assertThat(VisitController.sectionOf("/productos/?cat=quesos#x")).isEqualTo("productos");
        assertThat(VisitController.sectionOf("/en/products")).isEqualTo("productos");
        assertThat(VisitController.sectionOf("/en/products.html")).isEqualTo("productos");
        assertThat(VisitController.sectionOf("/temas/azucar")).isEqualTo("temas");
        assertThat(VisitController.sectionOf("/en/topics/sugar")).isEqualTo("temas");
        assertThat(VisitController.sectionOf("/about")).isEqualTo("other");
        assertThat(VisitController.sectionOf("/privacidad")).isEqualTo("other");
        assertThat(VisitController.sectionOf(null)).isEqualTo("other");
        assertThat(VisitController.sectionOf("  ")).isEqualTo("other");
    }

    @Test
    void deviceOf_usaLaCabeceraClientHintOElUserAgent() {
        assertThat(VisitController.deviceOf("?1", "Mozilla/5.0 (Windows NT 10.0)")).isEqualTo("mobile");
        assertThat(VisitController.deviceOf("?0", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile")).isEqualTo("desktop");
        assertThat(VisitController.deviceOf(null, "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1")).isEqualTo("mobile");
        assertThat(VisitController.deviceOf(null, "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36")).isEqualTo("mobile");
        assertThat(VisitController.deviceOf(null, "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15")).isEqualTo("mobile");
        assertThat(VisitController.deviceOf(null, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36")).isEqualTo("desktop");
        assertThat(VisitController.deviceOf(null, "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15")).isEqualTo("desktop");
        assertThat(VisitController.deviceOf(null, null)).isEqualTo("desktop");
    }
}
