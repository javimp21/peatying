package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import com.ragpeat.web.CountryVoteController.VoteRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class CountryVoteControllerTest {

    private final List<String> votes = new ArrayList<>();
    private ClientInfo clientInfo;
    private CountryVoteController controller;

    @BeforeEach
    void setUp() {
        clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.7");
        controller = new CountryVoteController(votes::add, clientInfo, limiter());
    }

    private static RateLimiter limiter() {
        return new RateLimiter(1, Duration.ofHours(24), 1, 100, Clock.systemUTC());
    }

    private static RateLimiter openLimiter() {
        return new RateLimiter(1000, Duration.ofHours(24), 1000, 1000, Clock.systemUTC());
    }

    private int vote(CountryVoteController c, String country, String website, MockHttpServletRequest http) {
        return c.vote(new VoteRequest(country, website), http).getStatusCode().value();
    }

    private int vote(String country) {
        return vote(controller, country, null, new MockHttpServletRequest());
    }

    @Test
    void countryFromTheListIsCounted() {
        assertThat(vote(" México ")).isEqualTo(201);
        assertThat(votes).containsExactly("México");
    }

    @Test
    void typedCountriesAreNormalizedToTheSpanishName() {
        controller = new CountryVoteController(votes::add, clientInfo, openLimiter());
        assertThat(vote("belgica")).isEqualTo(201);
        assertThat(vote("Ireland")).isEqualTo(201);
        assertThat(vote("republica  dominicana")).isEqualTo(201);
        assertThat(vote("MEXICO")).isEqualTo(201);
        assertThat(votes).containsExactly("Bélgica", "Irlanda", "República Dominicana", "México");
    }

    @Test
    void unknownButValidNamesAreCapitalized() {
        assertThat(vote("escocia")).isEqualTo(201);
        assertThat(votes).containsExactly("Escocia");
    }

    @Test
    void textThatIsNotACountryIsRejected() {
        controller = new CountryVoteController(votes::add, clientInfo, openLimiter());
        for (String bad : new String[] {"Otro", "other", "http://spam", "Pais123", "a", "x".repeat(61), "<b>Chile</b>",
                "", "   ", null}) {
            assertThat(vote(bad)).as("«%s»", bad).isEqualTo(400);
        }
        assertThat(controller.vote(null, new MockHttpServletRequest()).getStatusCode().value()).isEqualTo(400);
        assertThat(votes).isEmpty();
    }

    @Test
    void honeypotAnswersNoContentAndSavesNothing() {
        assertThat(vote(controller, "Chile", "http://spam", new MockHttpServletRequest())).isEqualTo(204);
        assertThat(votes).isEmpty();
    }

    @Test
    void crossSiteRequestsAreForbidden() {
        MockHttpServletRequest crossSite = new MockHttpServletRequest();
        crossSite.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(vote(controller, "Chile", null, crossSite)).isEqualTo(403);
        assertThat(votes).isEmpty();
    }

    @Test
    void secondVoteInTwentyFourHoursIsRateLimited() {
        assertThat(vote("Chile")).isEqualTo(201);
        assertThat(vote("Perú")).isEqualTo(429);
        assertThat(votes).containsExactly("Chile");
    }

    @Test
    void fullCountryTableOnlyAcceptsKnownCountries() {
        CountryVoteController.Store full = new CountryVoteController.Store() {
            @Override
            public void vote(String country) {
                votes.add(country);
            }

            @Override
            public long countryCount() {
                return CountryVoteController.MAX_COUNTRIES;
            }
        };
        controller = new CountryVoteController(full, clientInfo, openLimiter());
        assertThat(vote("Narnialandia")).isEqualTo(429);
        assertThat(votes).isEmpty();
        assertThat(vote("belgium")).isEqualTo(201);
        assertThat(votes).containsExactly("Bélgica");
    }
}
