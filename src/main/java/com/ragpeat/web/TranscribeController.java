package com.ragpeat.web;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.Semaphore;

import com.ragpeat.chat.Transcriber;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * POST /api/transcribe (multipart: audio): la pregunta grabada con el micrófono, de vuelta como texto.
 * No crea conversación ni guarda nada: el texto vuelve a la caja de la pregunta y la persona decide si lo envía.
 */
@RestController
public class TranscribeController {

    private static final Logger log = LoggerFactory.getLogger(TranscribeController.class);
    /** Un minuto de voz pesa unos 0,5 MB en Chrome y hasta ~1 MB en Safari: 3 MB dejan margen sin abrir la puerta a más. */
    static final long MAX_BYTES = 3 * 1024 * 1024;

    private final Transcriber transcriber;
    private final ClientInfo clientInfo;
    private final JdbcClient jdbc;
    private final Clock clock;
    /**
     * Cada transcripción cuesta según los minutos de audio, y un script puede mandar audios muy comprimidos de muchos
     * minutos: topes bajos. 30 por persona y día sobran para preguntar por voz; 300 en total, de sobra para el uso real.
     */
    private final RateLimiter limiter;
    /** Grabaciones transcribiéndose a la vez como mucho: cada una ocupa un hilo del servidor mientras Groq responde. */
    static final int MAX_CONCURRENT = 6;
    private final Semaphore transcribing = new Semaphore(MAX_CONCURRENT);

    @Autowired
    public TranscribeController(Transcriber transcriber, ClientInfo clientInfo, JdbcClient jdbc) {
        this(transcriber, clientInfo, jdbc, Clock.systemUTC(),
                new RateLimiter(20, Duration.ofHours(1), 30, 300, Clock.systemUTC(), jdbc, "transcribe"));
    }

    TranscribeController(Transcriber transcriber, ClientInfo clientInfo, JdbcClient jdbc, Clock clock, RateLimiter limiter) {
        this.transcriber = transcriber;
        this.clientInfo = clientInfo;
        this.jdbc = jdbc;
        this.clock = clock;
        this.limiter = limiter;
    }

    record TranscribeResponse(String text) {}

    record ErrorResponse(String error) {}

    /** La página pregunta si hay micrófono: sin clave de Groq configurada, no se enseña el botón. */
    @GetMapping("/api/transcribe")
    public Map<String, Boolean> available() {
        return Map.of("enabled", transcriber.enabled());
    }

    @PostMapping("/api/transcribe")
    public ResponseEntity<?> transcribe(@RequestParam("audio") MultipartFile audio, HttpServletRequest http)
            throws IOException {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (!transcriber.enabled()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(new ErrorResponse("voice-off"));
        }
        if (audio.isEmpty() || audio.getSize() > MAX_BYTES) {
            return ResponseEntity.badRequest().body(new ErrorResponse("too-long"));
        }
        byte[] data = audio.getBytes();
        Optional<Transcriber.Kind> kind = Transcriber.detect(data);
        if (kind.isEmpty()) {
            return ResponseEntity.badRequest().body(new ErrorResponse("bad-format"));
        }
        // Antes del límite por IP: si no hay hueco, no se le gasta una grabación.
        if (!transcribing.tryAcquire()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).header(HttpHeaders.RETRY_AFTER, "30")
                    .body(new ErrorResponse("busy"));
        }
        try {
            if (!limiter.tryAcquire(clientInfo.ip(http))) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new ErrorResponse("too-many"));
            }
            String text = transcriber.transcribe(data, kind.get());
            if (text.isEmpty()) {
                return ResponseEntity.unprocessableEntity().body(new ErrorResponse("nothing-heard"));
            }
            recordUsage();
            return ResponseEntity.ok(new TranscribeResponse(text));
        } catch (RuntimeException e) {
            log.warn("No se pudo transcribir un audio: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(new ErrorResponse("failed"));
        } finally {
            transcribing.release();
        }
    }

    private void recordUsage() {
        if (jdbc == null) {
            return;
        }
        try {
            jdbc.sql("""
                    INSERT INTO voice_usage (day, transcriptions) VALUES (:day, 1)
                    ON CONFLICT (day) DO UPDATE SET transcriptions = voice_usage.transcriptions + 1
                    """).param("day", LocalDate.now(clock.withZone(ZoneOffset.UTC))).update();
        } catch (RuntimeException e) {
            log.warn("No se pudo apuntar el uso de voz: {}", e.toString());
        }
    }
}
