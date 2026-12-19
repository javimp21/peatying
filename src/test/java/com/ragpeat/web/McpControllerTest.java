package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.Semaphore;

import com.ragpeat.chat.ChatAnswer;
import com.ragpeat.chat.ChatListener;
import com.ragpeat.chat.ChatService;
import com.ragpeat.chat.ConversationRepository;
import com.ragpeat.search.SearchResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.json.JsonMapper;

class McpControllerTest {

    private ChatService chatService;
    private ConversationRepository conversations;
    private JdbcClient jdbc;
    private GeoLocator geo;
    private ClientInfo clientInfo;
    private JsonMapper json;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        chatService = mock(ChatService.class);
        conversations = mock(ConversationRepository.class);
        jdbc = mock(JdbcClient.class, RETURNS_DEEP_STUBS);
        geo = mock(GeoLocator.class);
        clientInfo = mock(ClientInfo.class);
        json = JsonMapper.builder().build();

        when(clientInfo.ip(any())).thenReturn("203.0.113.10");
        when(clientInfo.visitorHash(any(), eq("mcp"))).thenReturn("mcp-hash-1");
        when(geo.country("203.0.113.10")).thenReturn("Spain");
        when(conversations.create("mcp-hash-1", false)).thenReturn(UUID.fromString("00000000-0000-0000-0000-000000000001"));

        mvc = buildMvc(
                new RateLimiter(15, Duration.ofHours(1), 60, 250, Clock.systemUTC()),
                new RateLimiter(120, Duration.ofMinutes(1), 100_000, Clock.systemUTC()),
                new Semaphore(5));
    }

    private MockMvc buildMvc(RateLimiter toolLimiter, RateLimiter requestLimiter, Semaphore generating) {
        McpController controller = new McpController(
                chatService, conversations, jdbc, geo, clientInfo, json,
                toolLimiter, requestLimiter, generating);
        return MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    void initializeNegotiatesProtocolVersionAndReturnsCorsHeaders() throws Exception {
        mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"claude-code","version":"1.0"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"))
                .andExpect(jsonPath("$.jsonrpc").value("2.0"))
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.result.protocolVersion").value("2025-11-25"))
                .andExpect(jsonPath("$.result.capabilities.tools.listChanged").value(false))
                .andExpect(jsonPath("$.result.serverInfo.name").value("peatying"))
                .andExpect(jsonPath("$.result.instructions").isString());

        mvc.perform(post("/mcp/")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":"1999-01-01"}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.protocolVersion").value(McpController.DEFAULT_PROTOCOL_VERSION));
    }

    @Test
    void notificationReturns202AcceptedWithEmptyBody() throws Exception {
        MvcResult result = mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","method":"notifications/initialized"}
                                """))
                .andExpect(status().isAccepted())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"))
                .andReturn();
        assertThat(result.getResponse().getContentAsString()).isEmpty();
    }

    @Test
    void pingReturnsEmptyObjectResult() throws Exception {
        mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":"p1","method":"ping"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("p1"))
                .andExpect(jsonPath("$.result").isMap());
    }

    @Test
    void toolsListExposesAllThreeReadOnlyTools() throws Exception {
        mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":3,"method":"tools/list"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.tools.length()").value(3))
                .andExpect(jsonPath("$.result.tools[0].name").value("ask_peat"))
                .andExpect(jsonPath("$.result.tools[0].inputSchema.required[0]").value("question"))
                .andExpect(jsonPath("$.result.tools[0].inputSchema.properties.lang.enum[0]").value("es"))
                .andExpect(jsonPath("$.result.tools[0].annotations.readOnlyHint").value(true))
                .andExpect(jsonPath("$.result.tools[0].annotations.destructiveHint").value(false))
                .andExpect(jsonPath("$.result.tools[1].name").value("search_products"))
                .andExpect(jsonPath("$.result.tools[1].annotations.readOnlyHint").value(true))
                .andExpect(jsonPath("$.result.tools[2].name").value("check_ingredients"))
                .andExpect(jsonPath("$.result.tools[2].annotations.readOnlyHint").value(true));
    }

    @Test
    void searchProductsAndCheckIngredientsRunDeterministicallyWithoutCallingChatService() throws Exception {
        MvcResult search = mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":31,"method":"tools/call",
                                 "params":{"name":"search_products","arguments":{"country":"us","store":"Target","clean_only":true,"limit":5}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(false))
                .andReturn();
        String searchText = json.readTree(search.getResponse().getContentAsString()).at("/result/content/0/text").asText();
        assertThat(searchText).contains("Target", "Clean", "https://peatying.com/en/products");

        MvcResult cleanCheck = mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":32,"method":"tools/call",
                                 "params":{"name":"check_ingredients","arguments":{"ingredients":"Whole milk, cream, salt","lang":"en"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(false))
                .andReturn();
        assertThat(json.readTree(cleanCheck.getResponse().getContentAsString()).at("/result/content/0/text").asText())
                .contains("clean candidate");

        MvcResult flaggedCheck = mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":33,"method":"tools/call",
                                 "params":{"name":"check_ingredients","arguments":{"ingredients":"Water, canola oil, guar gum","lang":"en"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(false))
                .andReturn();
        assertThat(json.readTree(flaggedCheck.getResponse().getContentAsString()).at("/result/content/0/text").asText())
                .contains("Does not pass Peatying's filter", "Seed oil or palm oil", "canola, guar gum");

        verify(chatService, never()).answer(anyList(), anyString(), any(), any(), any());
    }

    @Test
    void toolsCallAnswersAndCitesAllSourceTypesWithoutLeakingCopyrightedText() throws Exception {
        SortedMap<Integer, SearchResult> cited = new TreeMap<>();
        cited.put(1, new SearchResult(11L, "sugar", "Glycemia, starch, and sugar",
                "https://raypeat.com/articles/articles/glycemia.shtml", "article", "SECRET_ARTICLE_RAW", 0.9, false));
        cited.put(2, new SearchResult(22L, "gen-energy", "Generative Energy, p. 35",
                "https://raypeat.com/products.shtml", "book", "COPYRIGHTED_BOOK_RAW_TEXT", 0.85, false));
        cited.put(3, new SearchResult(33L, "nl-2002", "Ray Peat's Newsletter, July 2002, p. 3",
                null, "newsletter", "COPYRIGHTED_NEWSLETTER_RAW_TEXT", 0.8, false));
        cited.put(4, new SearchResult(44L, "int-1", "Politics & Science (2015-03-01)",
                "https://peatying.com/interviews/int-1", "interview", "TRANSCRIPT_RAW", 0.75, false));

        when(chatService.answer(List.of(), "What did Peat say about sugar?", null, "en", ChatListener.NONE))
                .thenReturn(new ChatAnswer("Peat favored simple sugars [1][2][3][4].", cited, 1, 500, 120));

        MvcResult result = mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"ask_peat","arguments":{"question":"  What did Peat say about sugar?  ","lang":"en"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(false))
                .andExpect(jsonPath("$.result.content[0].type").value("text"))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        String text = json.readTree(body).at("/result/content/0/text").asText();
        assertThat(text)
                .contains("Peat favored simple sugars [1][2][3][4].")
                .contains("[1] Glycemia, starch, and sugar (article) — https://raypeat.com/articles/articles/glycemia.shtml")
                .contains("[2] Generative Energy, p. 35 (book) — https://raypeat.com/products.shtml")
                .contains("[3] Ray Peat's Newsletter, July 2002, p. 3 (newsletter)")
                .contains("[4] Politics & Science (2015-03-01) (interview) — https://peatying.com/interviews/int-1")
                .contains("Not medical advice.")
                .doesNotContain("COPYRIGHTED_BOOK_RAW_TEXT")
                .doesNotContain("COPYRIGHTED_NEWSLETTER_RAW_TEXT")
                .doesNotContain("SECRET_ARTICLE_RAW")
                .doesNotContain("TRANSCRIPT_RAW");

        verify(jdbc).sql(argThat((String sql) -> sql.contains("INSERT INTO page_views") && sql.contains("'mcp'")));
        verify(conversations).create("mcp-hash-1", false);
        verify(conversations).saveExchange(
                eq(UUID.fromString("00000000-0000-0000-0000-000000000001")),
                eq("What did Peat say about sugar?"),
                eq("Peat favored simple sugars [1][2][3][4]."),
                any(),
                argThat(map -> map.size() == 4 && map.get(2).equals(22L)));
    }

    @Test
    void toolsCallStillSucceedsIfAnalyticsRecordingFails() throws Exception {
        when(jdbc.sql(anyString())).thenThrow(new RuntimeException("db glitch"));
        when(chatService.answer(List.of(), "Coffee?", null, null, ChatListener.NONE))
                .thenReturn(new ChatAnswer("Coffee is protective.", new TreeMap<>(), 1, 100, 40));

        mvc.perform(post("/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"ask_peat","arguments":{"question":"Coffee?"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(false))
                .andExpect(jsonPath("$.result.content[0].text").value(
                        "Coffee is protective.\n\nSource: peatying.com (Ray Peat's work). Not medical advice."));
    }

    @Test
    void jsonRpcAndValidationErrorsFollowSpec() throws Exception {
        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON).content("{bad json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value(-32700));

        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON).content("[1,2,3]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value(-32600));

        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"1.0","id":null,"method":"ping"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.id").isEmpty())
                .andExpect(jsonPath("$.error.code").value(-32600));

        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":null,"method":"unknown/method"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isEmpty())
                .andExpect(jsonPath("$.error.code").value(-32601));

        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"other_tool","arguments":{"question":"hi"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.error.code").value(-32602));

        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"ask_peat","arguments":{"question":"   "}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(true));

        String tooLong = "a".repeat(ChatController.MAX_QUESTION_LENGTH + 1);
        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of(
                                "jsonrpc", "2.0", "id", 9, "method", "tools/call",
                                "params", java.util.Map.of("name", "ask_peat", "arguments", java.util.Map.of("question", tooLong))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(true));
    }

    @Test
    void rateLimitAndConcurrencyAndChatFailureReturnToolErrorsWithoutLeakingDetails() throws Exception {
        RateLimiter onePerHour = new RateLimiter(1, Duration.ofHours(1), 1, 10, Clock.systemUTC());
        MockMvc limitedMvc = buildMvc(
                onePerHour,
                new RateLimiter(120, Duration.ofMinutes(1), 100_000, Clock.systemUTC()),
                new Semaphore(5));
        when(chatService.answer(anyList(), anyString(), isNull(), isNull(), eq(ChatListener.NONE)))
                .thenReturn(new ChatAnswer("Ok.", new TreeMap<>(), 1, 10, 5));

        limitedMvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"ask_peat","arguments":{"question":"q1"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(false));

        limitedMvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"ask_peat","arguments":{"question":"q2"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(true));

        verify(chatService).answer(anyList(), anyString(), isNull(), isNull(), eq(ChatListener.NONE));

        // Busy semaphore must reject before consuming the caller's tool quota.
        RateLimiter fresh = new RateLimiter(1, Duration.ofHours(1), 1, 10, Clock.systemUTC());
        MockMvc busyMvc = buildMvc(
                fresh,
                new RateLimiter(120, Duration.ofMinutes(1), 100_000, Clock.systemUTC()),
                new Semaphore(0));
        busyMvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"ask_peat","arguments":{"question":"q3"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(true));
        assertThat(fresh.atLimit("203.0.113.10")).isFalse();

        // ChatService exception must not leak internal messages.
        when(chatService.answer(anyList(), eq("boom"), isNull(), isNull(), eq(ChatListener.NONE)))
                .thenThrow(new IllegalStateException("SECRET_STACK_DETAIL"));
        mvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"ask_peat","arguments":{"question":"boom"}}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(true))
                .andExpect(jsonPath("$.result.content[0].text").value(
                        "Peatying could not answer right now. Please try again in a few minutes."));
    }

    @Test
    void requestLimiterReturns429() throws Exception {
        MockMvc tightMvc = buildMvc(
                new RateLimiter(15, Duration.ofHours(1), 60, 250, Clock.systemUTC()),
                new RateLimiter(1, Duration.ofMinutes(1), 10, Clock.systemUTC()),
                new Semaphore(5));

        tightMvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":1,"method":"ping"}
                                """))
                .andExpect(status().isOk());

        tightMvc.perform(post("/mcp").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"jsonrpc":"2.0","id":2,"method":"ping"}
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"))
                .andExpect(jsonPath("$.error.code").value(-32000));

        verify(chatService, never()).answer(anyList(), anyString(), any(), any(), any());
    }

    @Test
    void httpGetDeleteAndOptionsFollowStreamableHttpSpec() throws Exception {
        mvc.perform(options("/mcp"))
                .andExpect(status().isNoContent())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"))
                .andExpect(header().string("Access-Control-Allow-Methods", "POST, GET, DELETE, OPTIONS"));

        mvc.perform(get("/mcp"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(header().string("Allow", "POST, OPTIONS"))
                .andExpect(header().string("Access-Control-Allow-Origin", "*"));

        mvc.perform(delete("/mcp/"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(header().string("Allow", "POST, OPTIONS"))
                .andExpect(header().string("Access-Control-Allow-Origin", "*"));
    }
}
