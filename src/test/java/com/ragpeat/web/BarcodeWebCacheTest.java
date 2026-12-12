package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Optional;

import com.ragpeat.TestcontainersConfiguration;
import com.ragpeat.web.BarcodeLookupController.JdbcWebCache;
import com.ragpeat.web.BarcodeLookupController.RawProduct;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

/** La migración V23 aplica y la caché web guarda aciertos y fallos, y cuenta solo las consultas del mes. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class BarcodeWebCacheTest {

    @Autowired
    JdbcClient jdbc;

    JdbcWebCache cache;

    @BeforeEach
    void setUp() {
        jdbc.sql("DELETE FROM barcode_web_cache").update();
        cache = new JdbcWebCache(jdbc);
    }

    @Test
    void storesHitsAndMissesAndReadsThemBack() {
        assertThat(cache.get("8431876128086")).isEmpty();
        cache.put("8431876128086", Optional.of(new RawProduct("Cecina", null, "Carrefour", null, null, List.of(), null, "https://www.carrefour.es/p/1")));
        cache.put("8410000000001", Optional.empty());
        RawProduct hit = cache.get("8431876128086").orElseThrow().orElseThrow();
        assertThat(hit.name()).isEqualTo("Cecina");
        assertThat(hit.store()).isEqualTo("Carrefour");
        assertThat(hit.storeUrl()).isEqualTo("https://www.carrefour.es/p/1");
        assertThat(cache.get("8410000000001").orElseThrow()).isEmpty();
    }

    @Test
    void firstResultWinsAndSearchBudgetSurvivesCacheRecreation() {
        cache.put("8431876128086", Optional.empty());
        cache.put("8431876128086", Optional.of(new RawProduct("Otro", null, null, null, null, List.of(), null, null)));
        assertThat(cache.get("8431876128086").orElseThrow()).isEmpty();
        jdbc.sql("INSERT INTO barcode_web_cache (code, found, looked_up_at) VALUES ('8410000000009', false, now() - interval '40 days')").update();
        assertThat(cache.reserveSearch()).isTrue();
        jdbc.sql("UPDATE request_budgets SET requests = :max WHERE operation = 'barcode_web'")
                .param("max", BarcodeLookupController.MONTHLY_WEB_LIMIT).update();
        assertThat(new JdbcWebCache(jdbc).reserveSearch()).isFalse();
    }

    @Test
    void countersAreIndependentAndRollOverOnlyForANewerPeriod() {
        var today = java.time.LocalDate.of(2026, 12, 12);
        assertThat(RequestBudget.reserve(jdbc, "chat", today, 1)).isTrue();
        assertThat(RequestBudget.reserve(jdbc, "chat", today, 1)).isFalse();
        assertThat(RequestBudget.reserve(jdbc, "mcp", today, 1)).isTrue();
        assertThat(RequestBudget.reserve(jdbc, "chat", today.plusDays(1), 1)).isTrue();
        assertThat(RequestBudget.reserve(jdbc, "chat", today, 1)).isFalse();
    }
}
