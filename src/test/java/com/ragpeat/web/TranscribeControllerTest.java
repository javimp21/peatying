package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import com.ragpeat.chat.Transcriber;
import com.ragpeat.web.TranscribeController.TranscribeResponse;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockMultipartFile;

class TranscribeControllerTest {

    private static final byte[] WEBM_BYTES = new byte[] {0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 1, 2, 3, 4};

    @Test
    void crossSiteIsForbiddenValidWebmRecordsVoiceUsageAndLimitReturns429() throws Exception {
        Transcriber transcriber = mock(Transcriber.class);
        when(transcriber.enabled()).thenReturn(true);
        when(transcriber.transcribe(any(), eq(Transcriber.Kind.WEBM))).thenReturn("What did Peat say about thyroid?");

        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.20");

        JdbcClient jdbc = mock(JdbcClient.class, RETURNS_DEEP_STUBS);
        var stmt = mock(JdbcClient.StatementSpec.class, RETURNS_DEEP_STUBS);
        when(jdbc.sql(anyString())).thenReturn(stmt);
        when(stmt.param(eq("day"), any(LocalDate.class))).thenReturn(stmt);

        Clock clock = Clock.fixed(Instant.parse("2026-12-18T10:00:00Z"), ZoneOffset.UTC);
        RateLimiter limiter = new RateLimiter(1, Duration.ofHours(1), 10, 100, clock);
        var controller = new TranscribeController(transcriber, clientInfo, jdbc, clock, limiter);

        var file = new MockMultipartFile("audio", "q.webm", "audio/webm", WEBM_BYTES);

        MockHttpServletRequest crossSite = new MockHttpServletRequest();
        crossSite.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(controller.transcribe(file, crossSite).getStatusCode().value()).isEqualTo(403);

        var ok = controller.transcribe(file, new MockHttpServletRequest());
        assertThat(ok.getStatusCode().value()).isEqualTo(200);
        assertThat(((TranscribeResponse) ok.getBody()).text()).isEqualTo("What did Peat say about thyroid?");
        verify(stmt).param("day", LocalDate.of(2026, 12, 18));

        assertThat(controller.transcribe(file, new MockHttpServletRequest()).getStatusCode().value()).isEqualTo(429);
    }
}
