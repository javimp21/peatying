package com.ragpeat.web;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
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
import org.springframework.core.io.ClassPathResource;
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
import tools.jackson.databind.JsonNode;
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
            + "nutrition, hormones, thyroid, sugar, PUFA, stress, supplements, or health. Use search_products "
            + "to look up vetted US or Spanish supermarket products, and check_ingredients to screen a product's "
            + "ingredient list against Peatying's additive and seed-oil filter. Present Peat's views as his own, "
            + "not as medical advice, and preserve source citations and links.";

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

    private static final Map<String, Object> SEARCH_PRODUCTS_TOOL = Map.of(
            "name", "search_products",
            "title", "Search Peatying grocery guides",
            "description", "Searches Peatying's vetted US ('us') or Spain ('es') supermarket guides for products "
                    + "without seed oils, gums, carrageenan, or nitrites. Zero LLM cost; returns matching products, "
                    + "stores, ratings, caveats, and guide URLs.",
            "inputSchema", Map.of(
                    "type", "object",
                    "properties", Map.of(
                            "country", Map.of(
                                    "type", "string",
                                    "enum", List.of("us", "es"),
                                    "description", "Market catalog to search: 'us' (United States) or 'es' (Spain)."),
                            "query", Map.of(
                                    "type", "string",
                                    "maxLength", 100,
                                    "description", "Optional search terms (product name, brand, or ingredient)."),
                            "category", Map.of(
                                    "type", "string",
                                    "maxLength", 50,
                                    "description", "Optional category slug (e.g. 'leche-yogur', 'quesos', 'helados', 'salsas')."),
                            "store", Map.of(
                                    "type", "string",
                                    "maxLength", 60,
                                    "description", "Optional supermarket or retailer filter (e.g. 'Walmart', 'Target', 'Kroger', 'Mercadona')."),
                            "clean_only", Map.of(
                                    "type", "boolean",
                                    "description", "If true, only return 'Clean' / 'Limpio' tier products."),
                            "limit", Map.of(
                                    "type", "integer",
                                    "minimum", 1,
                                    "maximum", 25,
                                    "description", "Maximum results to return (1-25, default 10).")),
                    "required", List.of("country"),
                    "additionalProperties", false),
            "annotations", Map.of(
                    "title", "Search Peatying grocery guides",
                    "readOnlyHint", true,
                    "destructiveHint", false,
                    "idempotentHint", true,
                    "openWorldHint", false));

    private static final Map<String, Object> CHECK_INGREDIENTS_TOOL = Map.of(
            "name", "check_ingredients",
            "title", "Check product ingredients",
            "description", "Screens an ingredient list deterministically against Peatying's filter for seed oils, "
                    + "palm oil, gums, carrageenan, industrial emulsifiers, artificial sweeteners, nitrites, "
                    + "preservatives, modified starch, and added iron.",
            "inputSchema", Map.of(
                    "type", "object",
                    "properties", Map.of(
                            "ingredients", Map.of(
                                    "type", "string",
                                    "minLength", 3,
                                    "maxLength", 3000,
                                    "description", "Full ingredient list copied from a product label."),
                            "lang", Map.of(
                                    "type", "string",
                                    "enum", List.of("en", "es"),
                                    "description", "Language for verdict explanations ('en' or 'es', default 'en').")),
                    "required", List.of("ingredients"),
                    "additionalProperties", false),
            "annotations", Map.of(
                    "title", "Check product ingredients",
                    "readOnlyHint", true,
                    "destructiveHint", false,
                    "idempotentHint", true,
                    "openWorldHint", false));

    private final Map<String, JsonNode> catalogCache = new ConcurrentHashMap<>();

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
                        Clock.systemUTC(), jdbc, "mcp"),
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
            case "tools/list" -> jsonRpcResult(rawId, Map.of("tools",
                    List.of(ASK_PEAT_TOOL, SEARCH_PRODUCTS_TOOL, CHECK_INGREDIENTS_TOOL)));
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
        if (params == null || !(params.get("name") instanceof String name)) {
            String given = params != null ? String.valueOf(params.get("name")) : "null";
            return jsonRpcError(id, -32602, "Unknown tool: " + given);
        }
        return switch (name) {
            case "ask_peat" -> handleAskPeat(id, params, http, ip);
            case "search_products" -> handleSearchProducts(id, params);
            case "check_ingredients" -> handleCheckIngredients(id, params);
            default -> jsonRpcError(id, -32602, "Unknown tool: " + name);
        };
    }

    private Map<String, Object> handleAskPeat(Object id, Map<?, ?> params, HttpServletRequest http, String ip) {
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

    private Map<String, Object> handleSearchProducts(Object id, Map<?, ?> params) {
        if (!(params.get("arguments") instanceof Map<?, ?> args)
                || !(args.get("country") instanceof String rawCountry)) {
            return jsonRpcError(id, -32602, "Missing required argument: country");
        }
        String country = rawCountry.trim().toLowerCase(Locale.ROOT);
        if (!"us".equals(country) && !"es".equals(country)) {
            return jsonRpcError(id, -32602, "country must be 'us' or 'es'");
        }
        String query = args.get("query") instanceof String q ? q.strip() : "";
        if (query.length() > 100) {
            return jsonRpcResult(id, toolResult("query must be at most 100 characters.", true));
        }
        String categoryFilter = args.get("category") instanceof String c ? c.strip().toLowerCase(Locale.ROOT) : "";
        String storeFilter = args.get("store") instanceof String s ? fold(s.strip()) : "";
        boolean cleanOnly = Boolean.TRUE.equals(args.get("clean_only"));
        int limit = 10;
        if (args.get("limit") instanceof Number n) {
            limit = Math.max(1, Math.min(25, n.intValue()));
        }

        JsonNode catalog = catalogCache.computeIfAbsent(country, this::loadCatalog);
        String guideBase = "https://peatying.com" + ("us".equals(country) ? "/en/products" : "/productos");
        String[] terms = fold(query).split("[^a-z0-9%]+");
        List<String> nonEmptyTerms = new ArrayList<>();
        for (String t : terms) {
            if (!t.isEmpty()) nonEmptyTerms.add(t);
        }

        record Match(int score, int tierOrder, String line) {}
        List<Match> matches = new ArrayList<>();
        for (JsonNode cat : catalog.path("categories")) {
            String catId = cat.path("id").asText("");
            if (!categoryFilter.isEmpty() && !catId.equals(categoryFilter) && !fold(cat.path("name").asText("")).contains(fold(categoryFilter))) {
                continue;
            }
            for (JsonNode p : cat.path("products")) {
                String tier = p.path("tier").asText("");
                if (cleanOnly && !"limpio".equals(tier)) continue;
                if (!storeFilter.isEmpty()) {
                    boolean hasStore = false;
                    for (JsonNode st : p.path("stores")) {
                        if (fold(st.asText("")).contains(storeFilter)) {
                            hasStore = true;
                            break;
                        }
                    }
                    if (!hasStore) continue;
                }
                String name = p.path("name").asText("");
                String nameFolded = fold(name);
                StringBuilder haystack = new StringBuilder(nameFolded).append(' ')
                        .append(fold(p.path("ingredients").asText(""))).append(' ')
                        .append(fold(p.path("matiz").asText(""))).append(' ')
                        .append(fold(cat.path("name").asText("")));
                p.path("brands").forEach(b -> haystack.append(' ').append(fold(b.asText(""))));
                p.path("stores").forEach(s -> haystack.append(' ').append(fold(s.asText(""))));
                p.path("variants").forEach(v -> haystack.append(' ').append(fold(v.path("name").asText("")))
                        .append(' ').append(fold(v.path("label").asText("")))
                        .append(' ').append(fold(v.path("ingredients").asText(""))));
                String hay = haystack.toString();
                int score = 0;
                boolean matchedAll = true;
                for (String term : nonEmptyTerms) {
                    if (!hay.contains(term)) {
                        matchedAll = false;
                        break;
                    }
                    score += nameFolded.contains(term) ? 10 : 2;
                }
                if (!matchedAll) continue;
                if (!nonEmptyTerms.isEmpty() && nameFolded.contains(fold(query))) score += 25;

                int tierOrder = switch (tier) {
                    case "limpio" -> 0;
                    case "con_matiz" -> 1;
                    default -> 2;
                };
                String rating = "us".equals(country)
                        ? switch (tier) { case "limpio" -> "Clean"; case "con_matiz" -> "Minor caveat"; default -> "Acceptable"; }
                        : switch (tier) { case "limpio" -> "Limpio"; case "con_matiz" -> "Con matiz"; default -> "Aceptable"; };
                List<String> stores = new ArrayList<>();
                p.path("stores").forEach(s -> stores.add(s.asText("")));
                String matiz = p.path("matiz").asText("");
                String line = "- **" + name + "**"
                        + (p.path("quantity").asText("").isBlank() ? "" : " (" + p.path("quantity").asText("") + ")")
                        + " — " + rating + (matiz.isBlank() ? "" : ": " + matiz)
                        + (stores.isEmpty() ? "" : " | Stores: " + String.join(", ", stores))
                        + " | " + guideBase + "?cat=" + catId;
                matches.add(new Match(score, tierOrder, line));
            }
        }
        matches.sort(Comparator.comparingInt(Match::score).reversed().thenComparingInt(Match::tierOrder));
        int total = matches.size();
        if (total == 0) {
            return jsonRpcResult(id, toolResult("No matching products in the " + country.toUpperCase(Locale.ROOT)
                    + " guide. Browse all categories at " + guideBase, false));
        }
        String body = matches.stream().limit(limit).map(Match::line).collect(Collectors.joining("\n"));
        String footer = total > limit
                ? "\n\nShowing " + limit + " of " + total + " matches. Full guide: " + guideBase
                : "\n\n" + total + " match(es). Full guide: " + guideBase;
        return jsonRpcResult(id, toolResult(body + footer, false));
    }

    private Map<String, Object> handleCheckIngredients(Object id, Map<?, ?> params) {
        if (!(params.get("arguments") instanceof Map<?, ?> args)
                || !(args.get("ingredients") instanceof String rawIngredients)) {
            return jsonRpcError(id, -32602, "Missing required argument: ingredients");
        }
        String ingredients = rawIngredients.strip();
        if (ingredients.length() > 3000 || ingredients.chars().filter(Character::isLetter).limit(3).count() < 3) {
            return jsonRpcResult(id, toolResult("ingredients must contain 3 to 3000 characters with at least 3 letters.", true));
        }
        boolean en = !("es".equals(args.get("lang")));
        BarcodeIngredientChecker.Result result = BarcodeIngredientChecker.check(ingredients, List.of(), en);
        String text;
        if ("avoid".equals(result.verdict())) {
            text = (en ? "Verdict: Does not pass Peatying's filter.\nFlagged categories: "
                    : "Veredicto: No pasa el filtro de Peatying.\nAlertas: ")
                    + String.join("; ", result.flags())
                    + (result.matches().isEmpty() ? "" : (en ? "\nMatched terms: " : "\nTérminos detectados: ")
                    + String.join(", ", result.matches()));
        } else if ("clean_candidate".equals(result.verdict())) {
            text = en
                    ? "Verdict: No major red flags found (clean candidate). This checks for seed oils, palm oil, gums, carrageenan, industrial emulsifiers, artificial sweeteners, nitrites, preservatives, modified starch, and added iron; it is not a full nutritional or safety review."
                    : "Veredicto: Pinta bien (sin alertas en el filtro automático). Revisa la etiqueta completa; no sustituye a una revisión completa ni es consejo médico.";
        } else {
            text = en ? "Verdict: Unknown (not enough readable ingredients)." : "Veredicto: Sin ingredientes suficientes.";
        }
        return jsonRpcResult(id, toolResult(text, false));
    }

    private JsonNode loadCatalog(String country) {
        try {
            ClassPathResource resource = new ClassPathResource("static/productos/catalogo-" + country + ".json");
            return json.readTree(resource.getContentAsString(StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String fold(String text) {
        return text == null ? "" : Normalizer.normalize(text, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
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
                    new AnswerMetrics(latencyMs, answer.usage(), answer.searches()),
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
