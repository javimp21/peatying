package com.ragpeat.search;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import com.ragpeat.embedding.PgVector;
import com.ragpeat.embedding.VoyageClient;
import com.ragpeat.eval.EvalQuestion;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Compare retrieval strategies on the same candidates without generating answers. Voyage calls are billable. */
@Component
public class RetrievalCommand implements CommandLineRunner {
    private final SearchService search;
    private final VoyageClient voyage;
    private final JsonMapper json;
    private final int limit;

    record Query(String id, String english, String keywords) {}
    record Run(String lang, String strategy, int rank, int expectedFound, int expected, long millis) {}

    public RetrievalCommand(SearchService search, VoyageClient voyage, JsonMapper json, @Value("${eval.limit:60}") int limit) {
        this.search = search;
        this.voyage = voyage;
        this.json = json;
        this.limit = limit;
    }

    @Override
    public void run(String... args) {
        if (args.length == 0 || !"retrieval".equals(args[0])) return;
        List<EvalQuestion> questions = json.readValue(Path.of("eval/questions.json").toFile(), new TypeReference<>() {});
        List<Query> queries = json.readValue(Path.of("eval/retrieval.json").toFile(), new TypeReference<>() {});
        var runs = new ArrayList<Run>();
        for (Query q : queries.stream().limit(limit).toList()) {
            var gold = questions.stream().filter(x -> x.id().equals(q.id())).findFirst().orElseThrow();
            if (gold.expectedArticles().isEmpty()) throw new IllegalArgumentException("Missing gold: " + q.id());
            for (String lang : List.of("es", "en")) {
                String text = lang.equals("es") ? gold.question() : q.english();
                long start = System.nanoTime();
                var pool = search.hybrid(PgVector.toLiteral(voyage.embedQuery(text)), q.keywords(), 30);
                long base = System.nanoTime() - start;
                runs.add(score(lang, "pool@30", gold, pool, base));
                runs.add(score(lang, "hybrid@5", gold, SearchService.withQuotas(pool, 5), base));
                for (int size : List.of(15, 30)) {
                    long before = System.nanoTime();
                    var ranked = search.reranked(text, q.keywords(), SearchService.withQuotas(pool, size));
                    long elapsed = base + System.nanoTime() - before;
                    runs.add(score(lang, "rerank" + size + "@5", gold, SearchService.withQuotas(ranked, 5), elapsed));
                    if (size == 30) runs.add(score(lang, "free30@5", gold, ranked.stream().limit(5).toList(), elapsed));
                }
            }
        }
        runs.stream().map(r -> r.lang() + " " + r.strategy()).distinct().forEach(key -> {
            List<Run> group = runs.stream().filter(r -> key.equals(r.lang() + " " + r.strategy())).toList();
            double recall = group.stream().mapToDouble(r -> (double) r.expectedFound() / r.expected()).average().orElseThrow();
            double mrr = group.stream().mapToDouble(r -> r.rank() == 0 ? 0 : 1.0 / r.rank()).average().orElseThrow();
            long p95 = group.stream().mapToLong(Run::millis).sorted().toArray()[(int) Math.ceil(group.size() * .95) - 1];
            System.out.printf("%s n=%d recall=%.3f MRR=%.3f p95=%dms%n", key, group.size(), recall, mrr, p95);
        });
    }

    static Run score(String lang, String strategy, EvalQuestion q, List<SearchResult> hits, long nanos) {
        List<String> expected = q.expectedArticles();
        int first = 0;
        for (int i = 0; i < hits.size(); i++) {
            if (expected.contains(hits.get(i).slug())) {
                first = i + 1;
                break;
            }
        }
        int found = (int) hits.stream().map(SearchResult::slug).distinct().filter(expected::contains).count();
        if (first == 0) System.out.printf("miss %s %s %s%n", q.id(), lang, strategy);
        return new Run(lang, strategy, first, found, expected.size(), nanos / 1_000_000);
    }
}
