package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

import com.ragpeat.chat.QuoteTranslator;
import com.ragpeat.ingest.InterviewChunker;
import com.ragpeat.web.TranslateController.ChunkText;
import com.ragpeat.web.TranslateController.TranslateRequest;
import com.ragpeat.web.TranslateController.TranslateResponse;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class TranslateControllerTest {

    private TranslateController controller(QuoteTranslator translator, TranslateController.ChunkLookup lookup) {
        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(org.mockito.ArgumentMatchers.any())).thenReturn("203.0.113.5");
        return new TranslateController(translator, clientInfo, lookup,
                new RateLimiter(40, Duration.ofMinutes(60), 1000, Clock.systemUTC()));
    }

    @Test
    void translatesArticleAndInterviewWithContextSplit() {
        QuoteTranslator translator = mock(QuoteTranslator.class);
        when(translator.toSpanish(List.of("Peat text."))).thenReturn(List.of("Texto de Peat."));
        when(translator.toSpanish(List.of("Later answer.", "Host: Question?"))).thenReturn(List.of("Respuesta.", "Host: ¿Pregunta?"));

        var ctrl = controller(translator, id -> id == 1L
                ? Optional.of(new ChunkText("Peat text.", "article"))
                : id == 2L
                ? Optional.of(new ChunkText(InterviewChunker.CONTEXT_HEADER + "\nHost: Question?\n\nLater answer.", "interview"))
                : Optional.empty());

        var articleResp = ctrl.translate(new TranslateRequest(1L), new MockHttpServletRequest());
        assertThat(articleResp.getStatusCode().value()).isEqualTo(200);
        assertThat(((TranslateResponse) articleResp.getBody()).translations()).containsExactly("Texto de Peat.");

        var interviewResp = ctrl.translate(new TranslateRequest(2L), new MockHttpServletRequest());
        assertThat(interviewResp.getStatusCode().value()).isEqualTo(200);
        assertThat(((TranslateResponse) interviewResp.getBody()).translations()).containsExactly("Respuesta.", "Host: ¿Pregunta?");
    }

    @Test
    void rejectsCrossSiteInvalidMissingAndCopyrightedSources() {
        var ctrl = controller(mock(QuoteTranslator.class), id -> id == 10L
                ? Optional.of(new ChunkText("Secret book text.", "book"))
                : id == 11L
                ? Optional.of(new ChunkText("Newsletter text.", "newsletter"))
                : Optional.empty());

        MockHttpServletRequest crossSite = new MockHttpServletRequest();
        crossSite.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(ctrl.translate(new TranslateRequest(1L), crossSite).getStatusCode().value()).isEqualTo(403);

        assertThat(ctrl.translate(null, new MockHttpServletRequest()).getStatusCode().value()).isEqualTo(400);
        assertThat(ctrl.translate(new TranslateRequest(0L), new MockHttpServletRequest()).getStatusCode().value()).isEqualTo(400);
        assertThat(ctrl.translate(new TranslateRequest(99L), new MockHttpServletRequest()).getStatusCode().value()).isEqualTo(404);
        assertThat(ctrl.translate(new TranslateRequest(10L), new MockHttpServletRequest()).getStatusCode().value()).isEqualTo(403);
        assertThat(ctrl.translate(new TranslateRequest(11L), new MockHttpServletRequest()).getStatusCode().value()).isEqualTo(403);
    }
}
