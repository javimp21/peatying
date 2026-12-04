package com.ragpeat.web;

import java.text.Normalizer;
import java.time.Clock;
import java.time.Duration;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * "¿Otro país?" de /productos: POST /api/country-votes suma un voto al país que pide la guía de compra.
 * Solo se guarda el país y el total de votos, nunca la IP.
 *
 * El país puede venir de la lista o escrito a mano ("Otro"): se normaliza (sin tildes, en español o en inglés) al
 * nombre canónico en español ("belgium" y "belgica" cuentan como "Bélgica"). Un texto que no sea un nombre
 * (números, enlaces, símbolos) se rechaza con 400.
 *
 * Contra el abuso: se rechazan los envíos desde otras webs (Sec-Fetch-Site: cross-site, 403), un campo trampa
 * ("website") que los programas rellenan (204 sin guardar), un voto por IP cada 24 horas con 100 al día en total (429)
 * y un tope de 250 países en la tabla: pasado, solo se admiten votos a los países ya conocidos (429), así nadie puede
 * llenarla con nombres inventados.
 */
@RestController
public class CountryVoteController {

    static final List<String> ALLOWED_COUNTRIES = List.of("México", "Argentina", "Colombia", "Chile", "Perú",
            "Estados Unidos", "Reino Unido", "Alemania", "Francia", "Italia", "Portugal", "Suiza", "Países Bajos",
            "Brasil", "Uruguay", "Ecuador", "Venezuela", "Costa Rica", "Canadá", "Australia", "Otro");

    /** Tope de países distintos en la tabla. */
    static final long MAX_COUNTRIES = 250;

    private static final Pattern VALID_NAME = Pattern.compile("^[\\p{L}\\p{M} .'-]+$");

    /** Nombre sin tildes y en minúsculas ("República Dominicana" -> "republica dominicana"). */
    private static String fold(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
    }

    /** Nombre normalizado (español o inglés, de la norma ISO) -> nombre canónico en español. */
    static final Map<String, String> CANONICAL_COUNTRIES;
    private static final Set<String> CANONICAL_NAMES;

    static {
        Map<String, String> map = new HashMap<>();
        Locale spanish = Locale.of("es");
        for (String code : Locale.getISOCountries()) {
            Locale country = Locale.of("", code);
            String name = country.getDisplayCountry(spanish);
            if (name.isBlank() || name.equals(code)) {
                continue;
            }
            map.put(fold(name), name);
            map.put(fold(country.getDisplayCountry(Locale.ENGLISH)), name);
        }
        for (String name : ALLOWED_COUNTRIES) {
            if (!name.equals("Otro")) {
                map.putIfAbsent(fold(name), name);
            }
        }
        CANONICAL_COUNTRIES = Map.copyOf(map);
        CANONICAL_NAMES = Set.copyOf(new HashSet<>(map.values()));
    }

    /** El país en su forma canónica; vacío si el texto no puede ser un nombre de país. */
    static Optional<String> normalizeCountry(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String text = raw.strip().replaceAll("\\s+", " ");
        if (text.length() < 2 || text.length() > 60 || !VALID_NAME.matcher(text).matches()) {
            return Optional.empty();
        }
        String folded = fold(text);
        if (folded.equals("otro") || folded.equals("other")) {
            return Optional.empty();
        }
        String canonical = CANONICAL_COUNTRIES.get(folded);
        if (canonical != null) {
            return Optional.of(canonical);
        }
        return Optional.of(text.substring(0, 1).toUpperCase(Locale.ROOT) + text.substring(1));
    }

    /** "website" es el campo trampa. */
    record VoteRequest(String country, String website) {}

    /** Dónde se guardan los votos: la base de datos, o una lista en los tests. */
    interface Store {
        void vote(String country);

        default long countryCount() {
            return 0;
        }
    }

    private final Store store;
    private final ClientInfo clientInfo;
    private final RateLimiter limiter;

    // Con dos constructores, Spring no sabe cuál usar: @Autowired le indica este (el otro es para los tests).
    @Autowired
    public CountryVoteController(JdbcClient jdbc, ClientInfo clientInfo) {
        this(new Store() {
            @Override
            public void vote(String country) {
                jdbc.sql("""
                        INSERT INTO country_votes (country, votes, updated_at) VALUES (:country, 1, now())
                        ON CONFLICT (country) DO UPDATE SET votes = country_votes.votes + 1, updated_at = now()
                        """).param("country", country).update();
            }

            @Override
            public long countryCount() {
                return jdbc.sql("SELECT count(*) FROM country_votes").query(Long.class).single();
            }
        }, clientInfo, new RateLimiter(1, Duration.ofHours(24), 1, 100, Clock.systemUTC()));
    }

    CountryVoteController(Store store, ClientInfo clientInfo, RateLimiter limiter) {
        this.store = store;
        this.clientInfo = clientInfo;
        this.limiter = limiter;
    }

    @PostMapping("/api/country-votes")
    public ResponseEntity<Void> vote(@RequestBody(required = false) VoteRequest request, HttpServletRequest http) {
        if ("cross-site".equalsIgnoreCase(http.getHeader("Sec-Fetch-Site"))) {
            return ResponseEntity.status(403).build();
        }
        if (request == null) {
            return ResponseEntity.badRequest().build();
        }
        if (request.website() != null && !request.website().isBlank()) {
            return ResponseEntity.noContent().build();       // trampa: no damos pistas ni guardamos nada
        }
        Optional<String> normalized = normalizeCountry(request.country());
        if (normalized.isEmpty()) {
            return ResponseEntity.badRequest().build();
        }
        String country = normalized.get();
        if (!limiter.tryAcquire(clientInfo.ip(http))) {
            return ResponseEntity.status(429).build();
        }
        if (!CANONICAL_NAMES.contains(country) && store.countryCount() >= MAX_COUNTRIES) {
            return ResponseEntity.status(429).build();
        }
        store.vote(country);
        return ResponseEntity.status(201).build();
    }
}
