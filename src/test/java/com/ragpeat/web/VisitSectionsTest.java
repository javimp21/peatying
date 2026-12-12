package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;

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

/** Las visitas se reparten por secciones (chat, guía, temas) y se acumulan en una sola fila por visitante y día. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class VisitSectionsTest {

    @Autowired
    WebApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
        jdbc.sql("DELETE FROM page_views").update();
    }

    private void visit(String page) throws Exception {
        mvc.perform(post("/api/visit").contentType("application/json").header("User-Agent", "visit-sections-test")
                .content("{\"referrer\":\"\",\"page\":\"" + page + "\"}")).andExpect(status().isNoContent());
    }

    private Map<String, Object> onlyRow() {
        List<Map<String, Object>> rows = jdbc.sql("SELECT entry_section, saw_chat, saw_shop, saw_topics, used_shop, device FROM page_views").query().listOfRows();
        assertThat(rows).hasSize(1);
        return rows.get(0);
    }

    @Test
    void firstPageSetsTheEntrySectionAndLaterPagesAccumulateWhatWasSeen() throws Exception {
        visit("/");
        visit("/productos");
        visit("/temas/azucar");
        visit("/about");
        Map<String, Object> row = onlyRow();
        assertThat(row.get("entry_section")).isEqualTo("chat");
        assertThat(row.get("saw_chat")).isEqualTo(true);
        assertThat(row.get("saw_shop")).isEqualTo(true);
        assertThat(row.get("saw_topics")).isEqualTo(true);
        assertThat(row.get("used_shop")).isEqualTo(false);
    }

    @Test
    void scannerFunnelKeepsUnknownAndUsefulSeparateEvenWhenEventsArriveOutOfOrder() throws Exception {
        visit("/en/topics/coffee");
        visit("/en/products");
        for (String event : List.of("unresolved", "camera_failed", "opened", "attempted")) {
            mvc.perform(post("/api/visit/shop-action").param("event", event).header("User-Agent", "visit-sections-test"))
                    .andExpect(status().isNoContent());
        }
        assertThat(jdbc.sql("SELECT scanner_manual_useful OR scanner_camera_useful FROM page_views").query(Boolean.class).single()).isFalse();
        mvc.perform(post("/api/visit/shop-action").param("event", "label_useful").header("User-Agent", "visit-sections-test"))
                .andExpect(status().isNoContent());
        assertThat(jdbc.sql("""
                SELECT scanner_label_useful AND scanner_unresolved AND NOT scanner_manual_useful AND NOT scanner_camera_useful
                FROM page_views
                """).query(Boolean.class).single()).isTrue();
        for (String event : List.of("manual_useful", "manual_useful", "repeated", "used")) {
            mvc.perform(post("/api/visit/shop-action").param("event", event).header("User-Agent", "visit-sections-test"))
                    .andExpect(status().isNoContent());
        }
        assertThat(jdbc.sql("""
                SELECT entry_section FROM page_views
                WHERE scanner_opened AND scanner_attempted AND scanner_unresolved
                  AND scanner_camera_failed AND scanner_repeated AND NOT scanner_error
                  AND scanner_manual_useful AND scanner_label_useful AND NOT scanner_camera_useful
                """).query(String.class).list()).containsExactly("temas");
    }

    @Test
    void shopActionMarksUsedShopAndRejectsCrossSite() throws Exception {
        visit("/en");
        mvc.perform(post("/api/visit/shop-action").header("User-Agent", "visit-sections-test")).andExpect(status().isNoContent());
        Map<String, Object> row = onlyRow();
        assertThat(row.get("entry_section")).isEqualTo("chat");
        assertThat(row.get("saw_shop")).isEqualTo(true);
        assertThat(row.get("used_shop")).isEqualTo(true);
        mvc.perform(post("/api/visit/shop-action").header("Sec-Fetch-Site", "cross-site")).andExpect(status().isForbidden());
    }

    @Test
    void shopActionWithoutPriorVisitCreatesTheRow() throws Exception {
        mvc.perform(post("/api/visit/shop-action").header("User-Agent", "visit-sections-test")).andExpect(status().isNoContent());
        Map<String, Object> row = onlyRow();
        assertThat(row.get("entry_section")).isEqualTo("productos");
        assertThat(row.get("used_shop")).isEqualTo(true);
    }

    @Test
    void deviceIsStoredFromTheClientHintOrTheUserAgentAndKeepsTheFirstOne() throws Exception {
        mvc.perform(post("/api/visit").contentType("application/json").header("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148")
                .content("{\"page\":\"/\"}")).andExpect(status().isNoContent());
        assertThat(onlyRow().get("device")).isEqualTo("mobile");
        jdbc.sql("DELETE FROM page_views").update();
        mvc.perform(post("/api/visit").contentType("application/json").header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0")
                .content("{\"page\":\"/\"}")).andExpect(status().isNoContent());
        assertThat(onlyRow().get("device")).isEqualTo("desktop");
        mvc.perform(post("/api/visit/shop-action").header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0").header("Sec-CH-UA-Mobile", "?1"))
                .andExpect(status().isNoContent());
        assertThat(onlyRow().get("device")).isEqualTo("desktop");
    }
}
