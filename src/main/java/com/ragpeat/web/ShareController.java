package com.ragpeat.web;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.ragpeat.chat.ConversationRepository;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * "Compartir" una respuesta: POST /api/share guarda una copia y devuelve su enlace; GET /r/{id} la enseña.
 *
 * Seguridad: la página la verá cualquiera en nuestro dominio, así que NADA de lo que se publica viene del
 * navegador. La pregunta y la respuesta se leen de nuestra base de datos (y solo con el id secreto de la
 * conversación, como los votos), y de las fuentes que manda la página solo se aceptan direcciones que estén
 * en nuestra tabla de documentos, con el título que tenemos nosotros. Así nadie puede colgar en peatying.com
 * un texto o un enlace inventado.
 */
@RestController
public class ShareController {

    private static final String SITE = "https://peatying.com";
    private static final String QUOTE_PREFIX = "Sobre esta parte de tu respuesta anterior: «";
    private static final String QUOTE_PREFIX_EN = "About this part of your previous answer: “";

    /** Los textos fijos de la página, en los dos idiomas de la web. */
    record Labels(String lang, String locale, String home, String topicsUrl, String topics, String toChat,
                  String crumbs, String sources, String article, String interview, String book, String ask, String note) {}

    private static final Labels ES = new Labels("es", "es_ES", "/", "/temas", "Temas", "Ir al chat",
            "Respuesta compartida", "Fuentes", "artículo", "entrevista", "libro",
            "Pregunta tú lo que quieras sobre Ray Peat →",
            "Respuesta generada por IA a partir de los artículos, libros, newsletters y entrevistas de Ray Peat. "
                    + "Puede contener errores y no es consejo médico.");
    private static final Labels EN = new Labels("en", "en_GB", "/en", "/en/topics", "Topics", "Go to the chat",
            "Shared answer", "Sources", "article", "interview", "book",
            "Ask anything about Ray Peat →",
            "AI-generated answer based on Ray Peat's articles, books, newsletters and interviews. "
                    + "It may contain errors and is not medical advice.");
    private static final Pattern CITATION = Pattern.compile("\\[(\\d{1,4})]");
    private static final Pattern ORDERED_LIST = Pattern.compile("^\\d+[.)]\\s+(.*)$");
    private static final Pattern UNORDERED_LIST = Pattern.compile("^[-*•]\\s+(.*)$");
    /** Enlace Markdown a una ruta interna ("/productos?cat=quesos"), ya sobre texto escapado (& llega como &amp;). */
    private static final Pattern INTERNAL_LINK =
            Pattern.compile("\\[([^\\]\\n]+)]\\((/(?!/)[a-zA-Z0-9/?=%_+-]+(?:&amp;[a-zA-Z0-9=%_+-]+)*)\\)");
    private static final char[] ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();

    private final JdbcClient jdbc;
    private final JsonMapper json;
    private final ClientInfo clientInfo;
    private final SecureRandom random = new SecureRandom();
    private final RateLimiter limiter = new RateLimiter(20, Duration.ofHours(1), 2000, Clock.systemUTC());

    public ShareController(JdbcClient jdbc, JsonMapper json, ClientInfo clientInfo) {
        this.jdbc = jdbc;
        this.json = json;
        this.clientInfo = clientInfo;
    }

    record SourceRef(int number, String url) {}

    record ShareRequest(UUID conversationId, Long messageId, List<SourceRef> sources, String lang) {}

    record ShareResponse(String url) {}

    record Source(int number, String title, String url, String type) {}

    @PostMapping("/api/share")
    public ResponseEntity<?> share(@RequestBody(required = false) ShareRequest request, HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (request == null || request.conversationId() == null || request.messageId() == null) {
            return ResponseEntity.badRequest().build();
        }
        // Ya compartida: el mismo enlace (sin gastar el límite). También aquí hace falta el id secreto de la
        // conversación: los ids de los mensajes son correlativos y, sin comprobarlo, cualquiera podría ir probándolos
        // y sacar el enlace de las respuestas que otros compartieron.
        Optional<String> existing = findExistingShare(request.messageId(), request.conversationId());
        if (existing.isPresent()) {
            return ResponseEntity.ok(new ShareResponse("/r/" + existing.get()));
        }
        if (!limiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).build();
        }
        List<Map<String, Object>> answerRows = jdbc.sql("""
                SELECT content, cited_chunks FROM chat_messages
                WHERE id = :m AND conversation_id = :c AND role = 'assistant'
                """).param("m", request.messageId()).param("c", request.conversationId()).query().listOfRows();
        Optional<String> question = jdbc.sql("""
                SELECT content FROM chat_messages
                WHERE conversation_id = :c AND role = 'user' AND id < :m
                ORDER BY id DESC LIMIT 1
                """).param("m", request.messageId()).param("c", request.conversationId()).query(String.class).optional();
        if (answerRows.isEmpty() || question.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        String answerText = (String) answerRows.getFirst().get("content");
        String citedChunks = (String) answerRows.getFirst().get("cited_chunks");
        List<Source> sources = resolveSources(answerText, citedChunks, request.sources());

        String id = newId();
        int inserted = jdbc.sql("""
                INSERT INTO shared_answers (id, message_id, question, answer, sources, lang)
                VALUES (:id, :m, :q, :a, CAST(:s AS jsonb), :lang)
                ON CONFLICT (message_id) DO NOTHING
                """)
                .param("id", id).param("m", request.messageId())
                .param("lang", "en".equals(request.lang()) ? "en" : "es")   // solo dos valores posibles
                .param("q", withoutQuote(question.get())).param("a", answerText)
                .param("s", json.writeValueAsString(sources))
                .update();
        if (inserted == 0) {
            id = findExistingShare(request.messageId(), request.conversationId()).orElse(id);
        }
        return ResponseEntity.ok(new ShareResponse("/r/" + id));
    }

    private Optional<String> findExistingShare(Long messageId, UUID conversationId) {
        return jdbc.sql("""
                SELECT s.id FROM shared_answers s
                JOIN chat_messages m ON m.id = s.message_id
                WHERE s.message_id = :m AND m.conversation_id = :c AND m.role = 'assistant'
                """).param("m", messageId).param("c", conversationId).query(String.class).optional();
    }

    private List<Source> resolveSources(String answerText, String citedChunks, List<SourceRef> clientSources) {
        Set<Integer> cited = new HashSet<>();
        Matcher m = CITATION.matcher(answerText);
        while (m.find()) {
            cited.add(Integer.parseInt(m.group(1)));
        }
        List<Source> sources = new ArrayList<>();
        if (citedChunks != null && !citedChunks.isBlank()) {
            Map<Integer, Long> decoded = ConversationRepository.decodeCited(citedChunks);
            List<Long> chunkIds = decoded.entrySet().stream()
                    .filter(e -> cited.contains(e.getKey()))
                    .map(Map.Entry::getValue)
                    .distinct()
                    .toList();
            if (!chunkIds.isEmpty()) {
                Map<Long, Map<String, Object>> byChunk = new HashMap<>();
                jdbc.sql("""
                        SELECT c.id AS chunk_id, d.title, d.url, d.source_type
                        FROM chunks c JOIN documents d ON d.id = c.document_id
                        WHERE c.id IN (:ids)
                        """).param("ids", chunkIds).query().listOfRows()
                        .forEach(row -> byChunk.put(((Number) row.get("chunk_id")).longValue(), row));
                for (Map.Entry<Integer, Long> entry : decoded.entrySet()) {
                    if (!cited.contains(entry.getKey())) continue;
                    Map<String, Object> doc = byChunk.get(entry.getValue());
                    if (doc != null) {
                        sources.add(new Source(entry.getKey(), (String) doc.get("title"),
                                (String) doc.get("url"), (String) doc.get("source_type")));
                    }
                }
            }
            return sources;
        }
        // Compatibilidad con mensajes antiguos sin cited_chunks: deduplicado y en una sola consulta.
        if (clientSources == null || clientSources.isEmpty() || cited.isEmpty()) {
            return sources;
        }
        Map<Integer, String> urlByNumber = new LinkedHashMap<>();
        int cap = Math.min(cited.size(), 30);
        for (SourceRef ref : clientSources) {
            if (urlByNumber.size() >= cap) break;
            if (ref != null && ref.url() != null && cited.contains(ref.number())) {
                urlByNumber.putIfAbsent(ref.number(), ref.url());
            }
        }
        if (urlByNumber.isEmpty()) {
            return sources;
        }
        Map<String, Map<String, Object>> byUrl = new HashMap<>();
        jdbc.sql("SELECT url, title, source_type FROM documents WHERE url IN (:urls)")
                .param("urls", urlByNumber.values().stream().distinct().toList())
                .query().listOfRows()
                .forEach(row -> byUrl.putIfAbsent((String) row.get("url"), row));
        for (Map.Entry<Integer, String> entry : urlByNumber.entrySet()) {
            Map<String, Object> doc = byUrl.get(entry.getValue());
            if (doc != null) {
                sources.add(new Source(entry.getKey(), (String) doc.get("title"), entry.getValue(),
                        (String) doc.get("source_type")));
            }
        }
        return sources;
    }

    @GetMapping("/r/{id:[a-zA-Z0-9]{10}}")
    public ResponseEntity<String> page(@PathVariable String id, HttpServletRequest http) {
        String sql = "HEAD".equalsIgnoreCase(http.getMethod())
                ? "SELECT question, answer, sources::text AS sources, lang FROM shared_answers WHERE id = :id"
                : """
                  UPDATE shared_answers SET views = views + 1 WHERE id = :id
                  RETURNING question, answer, sources::text AS sources, lang
                  """;
        List<Map<String, Object>> rows = jdbc.sql(sql).param("id", id).query().listOfRows();
        if (rows.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).contentType(MediaType.TEXT_HTML)
                    .body(document("Respuesta no encontrada", "", SITE + "/r/" + id,
                            "<h1>No existe</h1><p>Esta respuesta compartida no existe. <a href=\"/\">Pregunta tú</a>.</p>", ES));
        }
        Map<String, Object> row = rows.getFirst();
        Labels t = "en".equals(row.get("lang")) ? EN : ES;
        String question = (String) row.get("question");
        String answer = (String) row.get("answer");
        List<Source> sources = json.readValue((String) row.get("sources"), new TypeReference<List<Source>>() {});
        Map<Integer, Source> byNumber = new TreeMap<>();
        sources.forEach(s -> byNumber.put(s.number(), s));

        StringBuilder body = new StringBuilder();
        body.append("<p class=\"topic-crumbs\">").append(t.crumbs()).append(" · <a href=\"").append(t.home())
                .append("\">Ray Peat Chatbot</a></p>\n");
        body.append("<h1 class=\"share-question\">").append(invertedMarks(esc(question))).append("</h1>\n");
        body.append("<div class=\"share-answer\">").append(markdown(answer, byNumber)).append("</div>\n");
        if (!byNumber.isEmpty()) {
            body.append("<h2>").append(t.sources()).append("</h2>\n").append(sourceList(byNumber, t));
        }
        body.append("<p class=\"topic-ask\"><a href=\"").append(t.home()).append("\">").append(t.ask()).append("</a></p>\n");
        body.append("<p class=\"topic-note\">").append(esc(t.note())).append("</p>\n");
        String description = plain(answer);
        return ResponseEntity.ok().contentType(MediaType.TEXT_HTML)
                .body(document(question, description.length() > 155 ? description.substring(0, 152) + "…" : description,
                        SITE + "/r/" + id, body.toString(), t));
    }

    /**
     * Las fuentes, una vez cada documento: a menudo se citan varios trozos del mismo artículo ([1], [2], [3])
     * y salían tres "Coconut Oil" seguidos. Cada número conserva su ancla (#fuente-2) para los enlaces del texto.
     */
    static String sourceList(Map<Integer, Source> byNumber, Labels t) {
        Map<String, List<Source>> byUrl = new java.util.LinkedHashMap<>();
        byNumber.values().forEach(s -> byUrl.computeIfAbsent(s.url(), u -> new ArrayList<>()).add(s));
        StringBuilder html = new StringBuilder("<ul class=\"topic-sources share-sources\">\n");
        for (List<Source> group : byUrl.values()) {
            Source s = group.getFirst();
            html.append("<li>");
            for (int i = 0; i < group.size(); i++) {
                int n = group.get(i).number();
                html.append(i == 0 ? "" : ", ").append("<span class=\"share-n\" id=\"fuente-").append(n).append("\">").append(n).append("</span>");
            }
            html.append(" · <a href=\"").append(esc(s.url())).append("\" target=\"_blank\" rel=\"noopener\">").append(esc(s.title()))
                    .append("</a> <span>")
                    .append("interview".equals(s.type()) ? t.interview() : "book".equals(s.type()) ? t.book()
                            : "newsletter".equals(s.type()) ? "newsletter" : t.article())
                    .append("</span></li>\n");
        }
        return html.append("</ul>\n").toString();
    }

    /** "¿" y "¡" van en otra letra: la del título (Six Caps) los dibuja mal y montan sobre la siguiente. */
    static String invertedMarks(String html) {
        return html.replaceAll("([¿¡])", "<span class=\"inverted-mark\">$1</span>");
    }

    // --- Piezas ---------------------------------------------------------------------------

    private String newId() {
        char[] id = new char[10];
        for (int i = 0; i < id.length; i++) id[i] = ALPHABET[random.nextInt(ALPHABET.length)];
        return new String(id);
    }

    /** "Sobre esta parte de tu respuesta anterior: «…»\n\n¿pregunta?" -> "¿pregunta?" (y lo mismo en inglés). */
    static String withoutQuote(String question) {
        if (question.startsWith(QUOTE_PREFIX)) {
            int end = question.indexOf("»\n\n");
            if (end > 0) return question.substring(end + 3).strip();
        }
        if (question.startsWith(QUOTE_PREFIX_EN)) {
            int end = question.indexOf("”\n\n");
            if (end > 0) return question.substring(end + 3).strip();
        }
        return question;
    }

    /** Lo mismo que hace app.js con las respuestas: párrafos, listas, **negrita** y las citas [n] como enlaces. */
    static String markdown(String text, Map<Integer, Source> sources) {
        StringBuilder html = new StringBuilder();
        String list = null;
        List<String> paragraph = new ArrayList<>();
        // split() de Java descarta las líneas vacías del final: por eso se añade una línea en blanco explícita,
        // que hace que el último párrafo también se cierre.
        for (String raw : (text + "\n ").split("\n")) {
            String line = raw.strip();
            Matcher ol = ORDERED_LIST.matcher(line);
            Matcher ul = UNORDERED_LIST.matcher(line);
            String item = ol.matches() ? ol.group(1) : ul.matches() ? ul.group(1) : null;
            String type = ol.matches() ? "ol" : ul.matches() ? "ul" : null;
            if (line.isEmpty() || item != null) {
                if (!paragraph.isEmpty()) html.append("<p>").append(inline(String.join(" ", paragraph), sources)).append("</p>\n");
                paragraph.clear();
            }
            if (item != null) {
                if (!type.equals(list)) {
                    if (list != null) html.append("</").append(list).append(">\n");
                    html.append("<").append(type).append(">\n");
                    list = type;
                }
                html.append("<li>").append(inline(item, sources)).append("</li>\n");
            } else if (!line.isEmpty()) {
                if (list != null) { html.append("</").append(list).append(">\n"); list = null; }
                paragraph.add(line.replaceFirst("^#+\\s*", ""));
            }
        }
        if (list != null) html.append("</").append(list).append(">\n");
        return html.toString();
    }

    private static String inline(String text, Map<Integer, Source> sources) {
        String html = INTERNAL_LINK.matcher(esc(text).replaceAll("\\*\\*(.+?)\\*\\*", "<strong>$1</strong>"))
                .replaceAll("<a class=\"chat-link\" href=\"$2\">$1</a>");
        Matcher m = CITATION.matcher(html);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            int n = Integer.parseInt(m.group(1));
            m.appendReplacement(out, sources.containsKey(n)
                    ? "<a class=\"topic-cite\" href=\"#fuente-" + n + "\">" + n + "</a>" : "");
        }
        return m.appendTail(out).toString();
    }

    static String plain(String text) {
        return text.replaceAll("\\*\\*", "").replaceAll("\\[([^\\]\\n]+)]\\(/[^)\\s]*\\)", "$1").replaceAll("\\s*\\[\\d+]", "").replaceAll("(?m)^\\s*([-*•]|\\d+[.)])\\s+", "")
                .replaceAll("\\s+", " ").strip();
    }

    private static String esc(String text) {
        return HtmlUtils.htmlEscape(text, "UTF-8");
    }

    private static String document(String title, String description, String url, String body, Labels t) {
        String shortTitle = title.length() > 90 ? title.substring(0, 87) + "…" : title;
        return """
                <!doctype html>
                <html lang="%5$s">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <title>%1$s · Ray Peat Chatbot</title>
                  <meta name="description" content="%2$s">
                  <meta name="robots" content="noindex">
                  <meta name="color-scheme" content="light">
                  <meta property="og:type" content="article">
                  <meta property="og:site_name" content="Ray Peat Chatbot">
                  <meta property="og:title" content="%1$s">
                  <meta property="og:description" content="%2$s">
                  <meta property="og:url" content="%3$s">
                  <meta property="og:image" content="https://peatying.com/img/og-mascota.jpg">
                  <meta property="og:locale" content="%6$s">
                  <meta name="twitter:card" content="summary_large_image">
                  <link rel="icon" href="/img/favicon-mascota.png" type="image/png" sizes="144x144">
                  <script src="/theme.js"></script>
                  <script src="/visit.js"></script>
                  <link rel="stylesheet" href="/styles.css">
                </head>
                <body class="topic-page">
                  <div class="frame">
                    <header class="topbar">
                      <a href="%7$s" class="wordmark" aria-label="Ray Peat Chatbot"><img src="/img/logo.png" alt="" class="logo" width="30" height="30"><span class="wordmark-name">Ray Peat</span></a>
                      <nav class="actions"><a class="ghost" href="%8$s">%9$s</a><a class="ghost" href="%7$s">%10$s</a></nav>
                    </header>
                    <main class="topic">
                %4$s    </main>
                  </div>
                </body>
                </html>
                """.formatted(esc(shortTitle), esc(description), esc(url), body,
                        t.lang(), t.locale(), t.home(), t.topicsUrl(), t.topics(), t.toChat());
    }
}
