package com.ragpeat.web;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.Semaphore;

import com.ragpeat.chat.QuoteTranslator;
import com.ragpeat.ingest.InterviewChunker;
import com.ragpeat.search.SearchResult;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * POST /api/translate con {"chunkId": 123}: traduce al español el texto original de una fuente del corpus
 * (artículos y entrevistas; nunca libros ni newsletters con derechos de autor, y nunca texto arbitrario del cliente).
 * Responde {"translations": ["..."]} (o dos elementos si la entrevista incluye contexto previo).
 */
@RestController
public class TranslateController {

    private static final Logger log = LoggerFactory.getLogger(TranslateController.class);

    private final QuoteTranslator translator;
    private final ClientInfo clientInfo;
    private final ChunkLookup chunks;
    /** Contador propio, aparte del de preguntas: traducir no debe gastar el cupo de preguntas. */
    private final RateLimiter rateLimiter;
    /** Traducciones a la vez como mucho: cada una ocupa un hilo del servidor mientras Claude traduce. */
    static final int MAX_CONCURRENT = 8;
    private final Semaphore translating = new Semaphore(MAX_CONCURRENT);

    record ChunkText(String content, String sourceType) {}

    interface ChunkLookup {
        Optional<ChunkText> find(long chunkId);
    }

    @Autowired
    public TranslateController(QuoteTranslator translator, ClientInfo clientInfo, JdbcClient jdbc) {
        this(translator, clientInfo,
                chunkId -> jdbc.sql("""
                        SELECT c.content, d.source_type
                        FROM chunks c JOIN documents d ON d.id = c.document_id
                        WHERE c.id = :id
                        """).param("id", chunkId).query().listOfRows().stream().findFirst()
                        .map(r -> new ChunkText((String) r.get("content"), (String) r.get("source_type"))),
                new RateLimiter(40, Duration.ofMinutes(60), 120, 1000, Clock.systemUTC(), jdbc, "translate"));
    }

    TranslateController(QuoteTranslator translator, ClientInfo clientInfo, ChunkLookup chunks, RateLimiter rateLimiter) {
        this.translator = translator;
        this.clientInfo = clientInfo;
        this.chunks = chunks;
        this.rateLimiter = rateLimiter;
    }

    record TranslateRequest(Long chunkId) {}

    record TranslateResponse(List<String> translations) {}

    record ErrorResponse(String error) {}

    @PostMapping("/api/translate")
    public ResponseEntity<?> translate(@RequestBody(required = false) TranslateRequest request, HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (request == null || request.chunkId() == null || request.chunkId() <= 0) {
            return ResponseEntity.badRequest().body(new ErrorResponse("Nada que traducir."));
        }
        Optional<ChunkText> found = chunks.find(request.chunkId());
        if (found.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErrorResponse("Fuente no encontrada."));
        }
        ChunkText chunk = found.get();
        if (SearchResult.isCopyrighted(chunk.sourceType())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new ErrorResponse("Fuente con derechos de autor."));
        }
        InterviewChunker.Split split = InterviewChunker.splitContext(chunk.content());
        List<String> texts = split.context() != null && !split.context().isBlank()
                ? List.of(split.text(), split.context())
                : List.of(split.text());
        // Antes del límite por IP: si no hay hueco, no se le gasta una traducción.
        if (!translating.tryAcquire()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).header(HttpHeaders.RETRY_AFTER, "30")
                    .body(new ErrorResponse("Hay muchas traducciones a la vez. Prueba otra vez en un momento."));
        }
        try {
            if (!rateLimiter.tryAcquire(clientInfo.ip(http))) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                        .body(new ErrorResponse("Demasiadas traducciones seguidas. Prueba dentro de un rato."));
            }
            return ResponseEntity.ok(new TranslateResponse(translator.toSpanish(texts)));
        } catch (RuntimeException e) {
            log.warn("No se pudo traducir: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(new ErrorResponse("No se pudo traducir ahora."));
        } finally {
            translating.release();
        }
    }
}
