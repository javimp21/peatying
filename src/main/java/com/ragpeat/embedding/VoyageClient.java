package com.ragpeat.embedding;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/**
 * Habla con la API de Voyage: le mandas textos y te devuelve un embedding (vector) por cada uno.
 * Documentación: https://docs.voyageai.com/reference/embeddings-api
 */
@Component
public class VoyageClient {

    private static final Logger log = LoggerFactory.getLogger(VoyageClient.class);
    private static final String MODEL = "voyage-4";
    public static final int DIMENSIONS = 1024; // tiene que coincidir con vector(1024) de la migración V2

    private final RestClient http;
    private final RestClient interactive;
    private final String rerankModel;

    // @Value lee la propiedad voyage.api-key de application.properties (que a su vez sale de la variable de entorno).
    public VoyageClient(RestClient.Builder builder, @Value("${voyage.api-key}") String apiKey,
                        @Value("${voyage.rerank-model}") String rerankModel) {
        this.rerankModel = rerankModel;
        this.http = builder
                .baseUrl("https://api.voyageai.com/v1")
                .defaultHeader("Authorization", "Bearer " + apiKey)
                .build();
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3)).build());
        factory.setReadTimeout(Duration.ofSeconds(7));
        this.interactive = http.mutate().requestFactory(factory).build();
    }

    /** Para los chunks que guardamos. */
    public List<float[]> embedDocuments(List<String> texts) {
        return embed(texts, "document");
    }

    /** Para la pregunta del usuario. */
    public float[] embedQuery(String query) {
        return embed(List.of(query), "query").getFirst();
    }

    /**
     * Puntúa cada texto según lo bien que responde a la consulta (reranker). Más fino que comparar embeddings:
     * lee la consulta y el texto juntos. Devuelve una puntuación por texto, en el mismo orden.
     * Documentación: https://docs.voyageai.com/reference/reranker-api
     */
    public double[] rerank(String query, List<String> texts) {
        if (texts.isEmpty()) return new double[0];
        RerankResponse response = interactive.post()
                .uri("/rerank")
                .body(new RerankRequest(query, texts, rerankModel))
                .retrieve()
                .body(RerankResponse.class);
        if (response == null || response.data() == null) {
            throw new IllegalStateException("Empty rerank response from Voyage");
        }
        if (response.usage() != null) log.info("provider=voyage operation=rerank model={} tokens={}",
                rerankModel, response.usage().totalTokens());
        if (response.data().size() != texts.size()) throw new IllegalStateException("Incomplete reranking");
        double[] scores = new double[texts.size()];
        response.data().forEach(item -> scores[item.index()] = item.relevanceScore());
        return scores;
    }

    /**
     * input_type ("document" o "query") le dice a Voyage para qué es el texto: así optimiza
     * los vectores para que una PREGUNTA quede cerca de los DOCUMENTOS que la responden.
     */
    private List<float[]> embed(List<String> texts, String inputType) {
        EmbeddingRequest request = new EmbeddingRequest(texts, MODEL, inputType);

        for (int attempt = 1; ; attempt++) {
            try {
                EmbeddingResponse response = (inputType.equals("query") ? interactive : http).post()
                        .uri("/embeddings")
                        .body(request)                       // el record se convierte a JSON solo (Jackson)
                        .retrieve()                          // lanza excepción si la respuesta es un error 4xx/5xx
                        .body(EmbeddingResponse.class);      // y el JSON de vuelta se convierte en el record

                // La API devuelve cada vector con su "index"; ordenamos por él para asegurar
                // que el vector i corresponde al texto i.
                if (response == null || response.data() == null) {
                    throw new IllegalStateException("Empty embedding response from Voyage");
                }
                if (response.usage() != null) log.info("provider=voyage operation={} model={} tokens={}",
                        inputType, MODEL, response.usage().totalTokens());
                return response.data().stream()
                        .sorted(Comparator.comparingInt(EmbeddingItem::index))
                        .map(EmbeddingItem::embedding)
                        .toList();
            } catch (HttpClientErrorException.TooManyRequests e) {
                // 429 = "vas demasiado rápido". Esperamos y reintentamos, cada vez un poco más.
                if (inputType.equals("query") || attempt == 5) {
                    throw e;
                }
                long waitSeconds = 20L * attempt;
                log.warn("Límite de Voyage alcanzado; espero {} s (intento {}/5)", waitSeconds, attempt);
                sleep(waitSeconds * 1000);
            }
        }
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    // Estos records reflejan el JSON que manda y devuelve la API.
    // @JsonProperty: en JSON el campo se llama "input_type", pero en Java preferimos inputType.
    record EmbeddingRequest(List<String> input, String model, @JsonProperty("input_type") String inputType) {}

    record Usage(@JsonProperty("total_tokens") long totalTokens) {}

    record EmbeddingResponse(List<EmbeddingItem> data, Usage usage) {}

    record EmbeddingItem(int index, float[] embedding) {}

    record RerankRequest(String query, List<String> documents, String model) {}

    record RerankResponse(List<RerankItem> data, Usage usage) {}

    record RerankItem(int index, @JsonProperty("relevance_score") double relevanceScore) {}
}
