package com.ragpeat.web;

import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import java.util.stream.Collectors;

import com.ragpeat.chat.ChatAnswer;
import com.ragpeat.chat.ChatListener;
import com.ragpeat.chat.ChatService;
import com.ragpeat.chat.ConversationRepository;
import com.ragpeat.chat.ConversationRepository.AnswerMetrics;
import com.ragpeat.search.SearchResult;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

/**
 * Servidor MCP remoto (Streamable HTTP, sin estado) en /mcp.
 *
 * Expone una única herramienta de solo lectura, {@code ask_peat}, conectada al mismo RAG agéntico
 * de la web (78 artículos, 5 libros, 53 newsletters y 221 entrevistas) sin devolver nunca el texto
 * crudo de libros ni newsletters con derechos de autor.
 */
@RestController
public class McpController {

    private static final Logger log = LoggerFactory.getLogger(McpController.class);

    static final String DEFAULT_PROTOCOL_VERSION = "2025-06-18";
    static final List<String> SUPPORTED_PROTOCOL_VERSIONS = List.of(
            "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05");

    private static final String SERVER_INSTRUCTIONS =
            "Use ask_peat whenever the user asks what Ray Peat thought, said, or recommended about biology, "
            + "nutrition, hormones, thyroid, sugar, PUFA, stress, supplements, or health. Pass a self-contained "
            + "question (include relevant context on follow-ups). Present Peat's views as his own, not as medical "
            + "advice, and preserve source citations and links.";

    private static final Map<String, Object> ASK_PEAT_TOOL = Map.of(
            "name", "ask_peat",
            "title", "Ask Ray Peat's work",
            "description", "Answers questions about the ideas of biologist Ray Peat (1936–2022) grounded exclusively "
                    + "in his own work: 78 articles, 5 books, 53 newsletter issues, and 221 radio interviews. Returns "
                    + "a synthesized answer with numbered citations [1], [2]... and source links (books and newsletters "
                    + "are cited by page or date without exposing copyrighted text). Answers in the language of the "
                    + "question. Pass a self-contained question (include relevant context if it is a follow-up). Not "
                    + "medical advice.",
            "inputSchema", Map.of(
                    "type", "object",
                    "properties", Map.of(
                            "question", Map.of(
                                    "type", "string",
                                    "minLength", 1,
                                    "maxLength", ChatController.MAX_QUESTION_LENGTH,
                                    "description", "Self-contained question about Ray Peat's ideas, in any language."),
                            "lang", Map.of(
                                    "type", "string",
                                    "enum", List.of("es", "en"),
                                    "description", "Optional fallback language ('es' or 'en') if the question text is ambiguous.")),
                    "required", List.of("question"),
                    "additionalProperties", false),
            "annotations", Map.of(
                    "title", "Ask Ray Peat's work",
                    "readOnlyHint", true,
                    "destructiveHint", false,
                    "idempotentHint", false,
                    "openWorldHint", false));

    private final ChatService chatService;
    private final ConversationRepository conversations;
    private final JdbcClient jdbc;
    private final GeoLocator geo;
    private final ClientInfo clientInfo;
    private final JsonMapper json;
    private final RateLimiter toolLimiter;
    private final RateLimiter requestLimiter;
    private final Semaphore generating;

    @Autowired
    public McpController(ChatService chatService, ConversationRepository conversations, JdbcClient jdbc,
                         GeoLocator geo, ClientInfo clientInfo, JsonMapper json,
                         @Value("${mcp.limit.per-ip:15}") int perIpLimit,
                         @Value("${mcp.limit.window-minutes:60}") int windowMinutes,
                         @Value("${mcp.limit.per-ip-daily:60}") int perIpDailyLimit,
                         @Value("${mcp.limit.daily:250}") int dailyLimit,
                         @Value("${mcp.limit.concurrent:5}") int maxConcurrent) {
        this(chatService, conversations, jdbc, geo, clientInfo, json,
                new RateLimiter(perIpLimit, Duration.ofMinutes(windowMinutes), perIpDailyLimit, dailyLimit,
                        Clock.systemUTC()),
                new RateLimiter(120, Duration.ofMinutes(1), 100_000, Clock.systemUTC()),
                new Semaphore(maxConcurrent));
    }

    McpController(ChatService chatService, ConversationRepository conversations, JdbcClient jdbc,
                  GeoLocator geo, ClientInfo clientInfo, JsonMapper json,
                  RateLimiter toolLimiter, RateLimiter requestLimiter, Semaphore generating) {
        this.chatService = chatService;
        this.conversations = conversations;
        this.jdbc = jdbc;
        this.geo = geo;
        this.clientInfo = clientInfo;
        this.json = json;
        this.toolLimiter = toolLimiter;
        this.requestLimiter = requestLimiter;
        this.generating = generating;
    }

    private static HttpHeaders corsHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "*");
        headers.set(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, "POST, GET, DELETE, OPTIONS");
        headers.set(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS,
                "Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id");
        headers.set(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "MCP-Protocol-Version, Mcp-Session-Id");
        headers.set(HttpHeaders.ACCESS_CONTROL_MAX_AGE, "86400");
        return headers;
    }

    @RequestMapping(value = {"/mcp", "/mcp/"}, method = RequestMethod.OPTIONS)
    public ResponseEntity<Void> options() {
        return ResponseEntity.noContent().headers(corsHeaders()).build();
    }

    @GetMapping({"/mcp", "/mcp/"})
    public ResponseEntity<Void> getNotAllowed() {
        return methodNotAllowed();
    }

    @DeleteMapping({"/mcp", "/mcp/"})
    public ResponseEntity<Void> deleteNotAllowed() {
        return methodNotAllowed();
    }

    private ResponseEntity<Void> methodNotAllowed() {
        HttpHeaders headers = corsHeaders();
        headers.set(HttpHeaders.ALLOW, "POST, OPTIONS");
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).headers(headers).build();
    }

    @PostMapping(value = {"/mcp", "/mcp/"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> post(@RequestBody(required = false) String rawBody, HttpServletRequest http) {
        HttpHeaders headers = corsHeaders();
        String ip = clientInfo.ip(http);
        if (!requestLimiter.tryAcquire(ip)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).headers(headers)
                    .body(jsonRpcError(null, -32000, "Too many requests. Please try again shortly."));
        }
        if (rawBody == null || rawBody.isBlank()) {
            return ResponseEntity.badRequest().headers(headers).body(jsonRpcError(null, -32600, "Invalid Request"));
        }
        Object parsed;
        try {
            parsed = json.readValue(rawBody, Object.class);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().headers(headers).body(jsonRpcError(null, -32700, "Parse error"));
        }
        if (!(parsed instanceof Map<?, ?> req)) {
            return ResponseEntity.badRequest().headers(headers).body(jsonRpcError(null, -32600, "Invalid Request"));
        }
        Object rawId = req.get("id");
        if (!"2.0".equals(req.get("jsonrpc"))
                || !(req.get("method") instanceof String method)
                || method.isBlank()) {
            return ResponseEntity.badRequest().headers(headers).body(jsonRpcError(rawId, -32600, "Invalid Request"));
        }
        if (!req.containsKey("id")) {
            return ResponseEntity.accepted().headers(headers).build();
        }
        Object rawParams = req.get("params");
        if (rawParams != null && !(rawParams instanceof Map<?, ?>)) {
            return ResponseEntity.ok().headers(headers).body(jsonRpcError(rawId, -32602, "Invalid params"));
        }
        Map<?, ?> params = (Map<?, ?>) rawParams;
        Object body = switch (method) {
            case "initialize" -> handleInitialize(rawId, params);
            case "ping" -> jsonRpcResult(rawId, Map.of());
            case "tools/list" -> jsonRpcResult(rawId, Map.of("tools", List.of(ASK_PEAT_TOOL)));
            case "tools/call" -> handleToolCall(rawId, params, http, ip);
            default -> jsonRpcError(rawId, -32601, "Method not found: " + method);
        };
        return ResponseEntity.ok().headers(headers).body(body);
    }

    private Map<String, Object> handleInitialize(Object id, Map<?, ?> params) {
        String requested = params != null && params.get("protocolVersion") instanceof String s ? s : null;
        String negotiated = requested != null && SUPPORTED_PROTOCOL_VERSIONS.contains(requested)
                ? requested
                : DEFAULT_PROTOCOL_VERSION;
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("protocolVersion", negotiated);
        result.put("capabilities", Map.of("tools", Map.of("listChanged", false)));
        result.put("serverInfo", Map.of(
                "name", "peatying",
                "title", "Peatying — Ray Peat's work",
                "version", "1.0.0",
                "websiteUrl", "https://peatying.com"));
        result.put("instructions", SERVER_INSTRUCTIONS);
        return jsonRpcResult(id, result);
    }

    private Map<String, Object> handleToolCall(Object id, Map<?, ?> params, HttpServletRequest http, String ip) {
        if (params == null || !(params.get("name") instanceof String name) || !"ask_peat".equals(name)) {
            String given = params != null ? String.valueOf(params.get("name")) : "null";
            return jsonRpcError(id, -32602, "Unknown tool: " + given);
        }
        if (!(params.get("arguments") instanceof Map<?, ?> args)
                || !(args.get("question") instanceof String rawQuestion)) {
            return jsonRpcError(id, -32602, "Missing required argument: question");
        }
        String question = rawQuestion.strip();
        if (question.isEmpty() || question.length() > ChatController.MAX_QUESTION_LENGTH) {
            return jsonRpcResult(id, toolResult(
                    "Question must be between 1 and " + ChatController.MAX_QUESTION_LENGTH + " characters.", true));
        }
        Object rawLang = args.get("lang");
        String pageLang = "es".equals(rawLang) || "en".equals(rawLang) ? (String) rawLang : null;

        if (!generating.tryAcquire()) {
            return jsonRpcResult(id, toolResult(
                    "Peatying is handling too many questions right now. Please try again in a few seconds.", true));
        }
        try {
            if (!toolLimiter.tryAcquire(ip)) {
                return jsonRpcResult(id, toolResult(
                        "Rate limit exceeded for Peatying MCP. Please try again later.", true));
            }
            long start = System.currentTimeMillis();
            ChatAnswer answer = chatService.answer(List.of(), question, null, pageLang, ChatListener.NONE);
            recordUsage(http, ip, question, answer, System.currentTimeMillis() - start);
            return jsonRpcResult(id, toolResult(formatAnswer(answer), false));
        } catch (Exception e) {
            log.error("Error atendiendo llamada MCP ask_peat", e);
            return jsonRpcResult(id, toolResult(
                    "Peatying could not answer right now. Please try again in a few minutes.", true));
        } finally {
            generating.release();
        }
    }

    private void recordUsage(HttpServletRequest http, String ip, String question, ChatAnswer answer, long latencyMs) {
        try {
            String visitor = clientInfo.visitorHash(http, "mcp");
            String country = geo.country(ip);
            jdbc.sql("""
                    INSERT INTO page_views (day, visitor_hash, referrer, country)
                    VALUES (CURRENT_DATE, :visitor, 'mcp', :country)
                    ON CONFLICT DO NOTHING
                    """)
                    .param("visitor", visitor)
                    .param("country", country)
                    .update();
            UUID conversationId = conversations.create(visitor, false);
            Map<Integer, Long> cited = answer.citedSources().entrySet().stream()
                    .collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().chunkId()));
            conversations.saveExchange(conversationId, question, answer.text(),
                    new AnswerMetrics(latencyMs, answer.inputTokens(), answer.outputTokens(), answer.searches()),
                    cited);
        } catch (Exception e) {
            log.warn("No se pudo registrar uso de MCP: {}", e.toString());
        }
    }

    /** Formatea la respuesta y las citas sin exponer nunca el texto de libros ni newsletters con copyright. */
    static String formatAnswer(ChatAnswer answer) {
        StringBuilder out = new StringBuilder(answer.text().strip());
        if (!answer.citedSources().isEmpty()) {
            out.append("\n\nSources:\n");
            for (Map.Entry<Integer, SearchResult> entry : answer.citedSources().entrySet()) {
                SearchResult r = entry.getValue();
                out.append('[').append(entry.getKey()).append("] ")
                        .append(r.title())
                        .append(" (").append(r.sourceType()).append(')');
                if (r.url() != null && !r.url().isBlank()) {
                    out.append(" — ").append(r.url());
                }
                out.append('\n');
            }
            out.setLength(out.length() - 1);
        }
        out.append("\n\nSource: peatying.com (Ray Peat's work). Not medical advice.");
        return out.toString();
    }

    private static Map<String, Object> toolResult(String text, boolean isError) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("content", List.of(Map.of("type", "text", "text", text)));
        result.put("isError", isError);
        return result;
    }

    private static Map<String, Object> jsonRpcResult(Object id, Object result) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("jsonrpc", "2.0");
        response.put("id", id);
        response.put("result", result);
        return response;
    }

    private static Map<String, Object> jsonRpcError(Object id, int code, String message) {
        Map<String, Object> error = new LinkedHashMap<>();
        error.put("code", code);
        error.put("message", message);
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("jsonrpc", "2.0");
        response.put("id", id);
        response.put("error", error);
        return response;
    }
}
