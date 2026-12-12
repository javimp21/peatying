package com.ragpeat.chat;

import com.anthropic.models.messages.Message;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Token buckets are disjoint. Estimated USD, not an invoice or the cost of other providers. */
public record AnswerUsage(String model, long input, long output, long cacheRead, long cacheWrite) {
    private static final Logger log = LoggerFactory.getLogger(AnswerUsage.class);

    public AnswerUsage plus(Message message) {
        var usage = message.usage();
        return new AnswerUsage(model, input + usage.inputTokens(), output + usage.outputTokens(),
                cacheRead + usage.cacheReadInputTokens().orElse(0L),
                cacheWrite + usage.cacheCreationInputTokens().orElse(0L));
    }

    public double estimatedUsd() {
        // Project rate assumptions per million tokens; default ephemeral cache lifetime is 5 minutes.
        double inputRate = model.contains("sonnet") ? 2.0 : 0.10;
        return inputRate * (input + output * 5.0 + cacheRead * 0.1 + cacheWrite * 1.25) / 1_000_000;
    }

    public static void logUsage(String operation, String model, Message response) {
        AnswerUsage u = new AnswerUsage(model, 0, 0, 0, 0).plus(response);
        log.info("provider=anthropic operation={} model={} input={} output={} cache_read={} cache_write={}",
                operation, model, u.input(), u.output(), u.cacheRead(), u.cacheWrite());
    }
}
