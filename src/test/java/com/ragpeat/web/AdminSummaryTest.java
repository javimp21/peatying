package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

import com.ragpeat.TestcontainersConfiguration;
import com.ragpeat.chat.ConversationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

/** Comprueba que /api/admin/summary incluye todos los datos desde el principio (más allá de 30 y 60 días). */
@SpringBootTest(properties = "admin.token=" + AdminSummaryTest.TOKEN)
@Import(TestcontainersConfiguration.class)
@Transactional
class AdminSummaryTest {

    static final String TOKEN = "clave-de-prueba-de-mas-de-veinte-letras";

    @Autowired
    WebApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test
    void summaryIncludesDataOlderThan30And60Days_andExcludesInternalConversations() throws Exception {
        LocalDate oldDate = LocalDate.now(ZoneOffset.UTC).minusDays(90);
        Instant oldInstant = oldDate.atTime(12, 0).toInstant(ZoneOffset.UTC);

        jdbc.sql("INSERT INTO page_views (day, visitor_hash, referrer, country) VALUES (:day, :hash, :ref, :country)")
                .param("day", Date.valueOf(oldDate))
                .param("hash", "old-visitor-1")
                .param("ref", "old-ref.example")
                .param("country", "Oldland")
                .update();

        UUID publicId = UUID.randomUUID();
        jdbc.sql("INSERT INTO conversations (id, created_at, visitor_hash, internal) VALUES (:id, :at, :hash, false)")
                .param("id", publicId)
                .param("at", Timestamp.from(oldInstant))
                .param("hash", "old-visitor-1")
                .update();
        jdbc.sql("""
                INSERT INTO chat_messages (conversation_id, role, content, created_at)
                VALUES (:id, 'user', 'old question', :at)
                """)
                .param("id", publicId)
                .param("at", Timestamp.from(oldInstant))
                .update();
        jdbc.sql("""
                INSERT INTO chat_messages (conversation_id, role, content, created_at, latency_ms, input_tokens, output_tokens, feedback)
                VALUES (:id, 'assistant', 'old answer', :at, 1500, 1000, 200, 1)
                """)
                .param("id", publicId)
                .param("at", Timestamp.from(oldInstant))
                .update();

        UUID internalId = UUID.randomUUID();
        jdbc.sql("INSERT INTO conversations (id, created_at, visitor_hash, internal) VALUES (:id, :at, :hash, true)")
                .param("id", internalId)
                .param("at", Timestamp.from(oldInstant))
                .param("hash", "internal-visitor")
                .update();
        jdbc.sql("""
                INSERT INTO chat_messages (conversation_id, role, content, created_at, feedback)
                VALUES (:id, 'assistant', 'internal answer', :at, -1)
                """)
                .param("id", internalId)
                .param("at", Timestamp.from(oldInstant))
                .update();

        jdbc.sql("INSERT INTO ai_bot_hits (day, bot, page, hits) VALUES (:day, :bot, :page, :hits)")
                .param("day", Date.valueOf(oldDate))
                .param("bot", "OldBot")
                .param("page", "/about")
                .param("hits", 4)
                .update();

        jdbc.sql("INSERT INTO country_votes (country, votes) VALUES ('Narnialandia', 7)").update();

        mvc.perform(get("/api/admin/summary")
                        .header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visits[?(@.day == '" + oldDate + "')].visitors", hasItem(1)))
                .andExpect(jsonPath("$.visits[?(@.day == '" + oldDate + "')].askers", hasItem(1)))
                .andExpect(jsonPath("$.daily[?(@.day == '" + oldDate + "')].conversations", hasItem(1)))
                .andExpect(jsonPath("$.daily[?(@.day == '" + oldDate + "')].questions", hasItem(1)))
                .andExpect(jsonPath("$.referrers[?(@.origin == 'old-ref.example')].visitors", hasItem(1)))
                .andExpect(jsonPath("$.locations[?(@.country == 'Oldland')].visitors", hasItem(1)))
                .andExpect(jsonPath("$.aiBots[?(@.bot == 'OldBot')].hits", hasItem(4)))
                .andExpect(jsonPath("$.countryVotes[?(@.country == 'Narnialandia')].votes", hasItem(7)))
                .andExpect(jsonPath("$.votes.up", is(1)))
                .andExpect(jsonPath("$.votes.down", is(0)))
                .andExpect(jsonPath("$.votes.answers", is(1)));
    }

    @Test
    void barcodeScansAndSuggestionPhotosFlowThroughThePanel() throws Exception {
        for (String[] scan : new String[][] {{"8410000000001", "catalog", "in_catalog"}, {"8410000000001", "catalog", "in_catalog"}, {"8410000000002", "lookup", "avoid"}}) {
            jdbc.sql("INSERT INTO barcode_scans (code, source, verdict, product_name, brand) VALUES (:c, :s, :v, 'Galletas', 'Marca')")
                    .param("c", scan[0]).param("s", scan[1]).param("v", scan[2]).update();
        }
        mvc.perform(get("/api/admin/summary").header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.barcodeScansTotal", is(3)))
                .andExpect(jsonPath("$.barcodeScans[0].code", is("8410000000001")))
                .andExpect(jsonPath("$.barcodeScans[0].scans", is(2)))
                .andExpect(jsonPath("$.barcodeScansByVerdict[?(@.verdict == 'avoid')].scans", hasItem(1)));

        long id = jdbc.sql("INSERT INTO suggestions (kind, page, message, product) VALUES ('product', '/productos', '', '[Foto]') RETURNING id")
                .query(Long.class).single();
        byte[] jpeg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};
        long photoId = jdbc.sql("INSERT INTO suggestion_photos (suggestion_id, content_type, data) VALUES (:id, 'image/jpeg', :data) RETURNING id")
                .param("id", id).param("data", jpeg).query(Long.class).single();

        mvc.perform(get("/api/admin/suggestions").header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + id + ")].photoIds", hasItem(hasItem((int) photoId))));
        String url = "/api/admin/suggestions/" + id + "/photos/" + photoId;
        mvc.perform(get(url)).andExpect(status().is4xxClientError());
        mvc.perform(get(url).header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Content-Type", "image/jpeg"))
                .andExpect(content().bytes(jpeg));
        mvc.perform(patch("/api/admin/suggestions/" + id).header("Authorization", "Bearer " + TOKEN)
                        .contentType("application/json").content("{\"status\":\"reviewed\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(get(url).header("Authorization", "Bearer " + TOKEN)).andExpect(status().isNotFound());
        mvc.perform(get("/api/admin/suggestions").header("Authorization", "Bearer " + TOKEN))
                .andExpect(jsonPath("$[?(@.id == " + id + ")].photoIds", hasItem(hasSize(0))));
    }

    @Test
    void countsScannerUsersOnceAcrossMethodsAndSeparatesGapsFromResolvedCodes() throws Exception {
        jdbc.sql("""
                INSERT INTO page_views (day, visitor_hash, referrer, entry_section, saw_shop, scanner_opened,
                                        scanner_attempted, scanner_camera_useful, scanner_manual_useful, scanner_label_useful)
                VALUES (current_date, 'a', 'perplexity.ai', 'temas', true, true, true, true, true, true),
                       (current_date, 'b', 'perplexity.ai', 'temas', false, false, false, false, false, false),
                       (current_date, 'c', 'perplexity.ai', 'temas', true, null, false, false, false, false),
                       (current_date, 'd', 'perplexity.ai', 'temas', true, true, true, false, false, true)
                """).update();
        jdbc.sql("""
                INSERT INTO barcode_scans (code, source, verdict) VALUES
                ('8410000000001', 'lookup', 'unknown'), ('8410000000001', 'catalog', 'in_catalog'),
                ('8410000000002', 'lookup', 'not_found'), ('8410000000002', 'lookup', 'unknown')
                """).update();
        mvc.perform(get("/api/admin/summary").header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scannerFunnel[?(@.channel == 'perplexity')].visitors", hasItem(3)))
                .andExpect(jsonPath("$.scannerFunnel[?(@.channel == 'perplexity')].guide_visitors", hasItem(2)))
                .andExpect(jsonPath("$.scannerFunnel[?(@.channel == 'perplexity')].useful", hasItem(2)))
                .andExpect(jsonPath("$.scannerFunnel[?(@.channel == 'perplexity')].label_useful", hasItem(2)))
                .andExpect(jsonPath("$.scannerGaps", hasSize(1)))
                .andExpect(jsonPath("$.scannerGaps[0].code", is("8410000000002")));
    }

    @Test
    void sectionFunnelSplitsVisitorsBySectionAndCountry() throws Exception {
        String[][] rows = {
            {"chat-shop", "España", "chat", "true", "true", "true"},
            {"shop-chat", "España", "productos", "true", "true", "false"},
            {"solo-chat", "Francia", "chat", "true", "false", "false"},
        };
        for (String[] r : rows) {
            jdbc.sql("""
                    INSERT INTO page_views (day, visitor_hash, country, entry_section, saw_chat, saw_shop, used_shop, device)
                    VALUES (CURRENT_DATE, :hash, :country, :entry, :chat, :shop, :used, :device)
                    """)
                    .param("hash", r[0]).param("country", r[1]).param("entry", r[2])
                    .param("chat", true).param("shop", !r[0].equals("solo-chat"))
                    .param("used", Boolean.parseBoolean(r[5])).param("device", r[0].equals("solo-chat") ? "desktop" : "mobile").update();
        }
        var conversations = new ConversationRepository(jdbc);
        var chat = conversations.create("chat-shop", false);
        conversations.saveExchange(chat, "Pregunta", "Respuesta", new ConversationRepository.AnswerMetrics(1, 2, 3, 1));
        var upload = conversations.create("solo-chat", false);
        conversations.addDocument(upload, "A");
        conversations.addDocument(upload, "B");
        assertThat(conversations.documentText(upload)).isEqualTo("[Documento 1]\nA\n\n[Documento 2]\nB");
        jdbc.sql("INSERT INTO barcode_scans (code, source, verdict) VALUES ('8410000000001', 'catalog', 'in_catalog')").update();
        jdbc.sql("""
                INSERT INTO barcode_scans (code, source, verdict, product_name, brand, store, country)
                VALUES ('001122334455', 'lookup', 'clean_candidate', 'Clean Butter', 'Brand', 'Target', 'United States')
                """).update();
        jdbc.sql("""
                INSERT INTO voice_usage (day, transcriptions)
                VALUES (CURRENT_DATE, 2), (CURRENT_DATE - 45, 3)
                """).update();

        mvc.perform(get("/api/admin/summary").header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sectionFunnel", hasSize(3)))
                .andExpect(jsonPath("$.sectionFunnel[0].scope", is("Todos")))
                .andExpect(jsonPath("$.sectionFunnel[0].visitors", is(3)))
                .andExpect(jsonPath("$.sectionFunnel[0].saw_chat", is(3)))
                .andExpect(jsonPath("$.sectionFunnel[0].saw_shop", is(2)))
                .andExpect(jsonPath("$.sectionFunnel[0].entry_chat", is(2)))
                .andExpect(jsonPath("$.sectionFunnel[0].entry_shop", is(1)))
                .andExpect(jsonPath("$.sectionFunnel[0].chat_to_shop", is(1)))
                .andExpect(jsonPath("$.sectionFunnel[0].shop_to_chat", is(1)))
                .andExpect(jsonPath("$.sectionFunnel[0].chat_asked", is(1)))
                .andExpect(jsonPath("$.sectionFunnel[0].shop_used", is(1)))
                .andExpect(jsonPath("$.sectionFunnel[1].scope", is("España")))
                .andExpect(jsonPath("$.sectionFunnel[1].visitors", is(2)))
                .andExpect(jsonPath("$.sectionFunnel[2].scope", is("Fuera de España")))
                .andExpect(jsonPath("$.sectionFunnel[2].visitors", is(1)))
                .andExpect(jsonPath("$.barcodeScans[0].last_at").exists())
                .andExpect(jsonPath("$.sectionFunnel[0].mobile", is(2)))
                .andExpect(jsonPath("$.sectionFunnel[0].with_device", is(3)))
                .andExpect(jsonPath("$.sectionFunnel[2].mobile", is(0)))
                .andExpect(jsonPath("$.devices[?(@.device == 'mobile')].visitors", hasItem(2)))
                .andExpect(jsonPath("$.devices[?(@.device == 'desktop')].visitors", hasItem(1)))
                .andExpect(jsonPath("$.voiceTranscriptionsTotal", is(5)))
                .andExpect(jsonPath("$.voiceTranscriptionsLast30d", is(2)))
                .andExpect(jsonPath("$.scannerCleanCandidates[0].code", is("001122334455")));
    }
}
