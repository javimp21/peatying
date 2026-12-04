package com.ragpeat.web;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

import com.ragpeat.TestcontainersConfiguration;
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
}
