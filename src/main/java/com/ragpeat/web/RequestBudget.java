package com.ragpeat.web;

import java.time.LocalDate;

import org.springframework.jdbc.core.simple.JdbcClient;

/** Reserve before a billable request. A restart or a failed response must not replenish the allowance. */
final class RequestBudget {
    private RequestBudget() {}

    static boolean reserve(JdbcClient jdbc, String operation, LocalDate period, int limit) {
        if (limit <= 0) return false;
        return jdbc.sql("""
                INSERT INTO request_budgets AS b (operation, period_start, requests)
                VALUES (:operation, :period, 1)
                ON CONFLICT (operation) DO UPDATE SET
                    requests = CASE WHEN b.period_start < EXCLUDED.period_start THEN 1 ELSE b.requests + 1 END,
                    period_start = EXCLUDED.period_start
                WHERE b.period_start < EXCLUDED.period_start
                   OR (b.period_start = EXCLUDED.period_start AND b.requests < :limit)
                """).param("operation", operation).param("period", period).param("limit", limit).update() == 1;
    }
}
