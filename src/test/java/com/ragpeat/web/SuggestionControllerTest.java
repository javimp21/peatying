package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import com.ragpeat.web.SuggestionController.Clean;
import com.ragpeat.web.SuggestionController.SuggestionRequest;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.mock.web.MockMultipartFile;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

class SuggestionControllerTest {

    private final List<Clean> saved = new ArrayList<>();
    private final List<String> countries = new ArrayList<>();
    private SuggestionController controller;
    private final HttpServletRequest http = new MockHttpServletRequest();

    private SuggestionController controllerWith(RateLimiter limiter) {
        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.7");
        GeoLocator geo = mock(GeoLocator.class);
        when(geo.country(any())).thenReturn("España");
        return new SuggestionController((s, country) -> { saved.add(s); countries.add(country); }, clientInfo, geo, limiter);
    }

    @BeforeEach
    void setUp() {
        controller = controllerWith(new RateLimiter(5, Duration.ofHours(1), 200, Clock.systemUTC()));
    }

    private static SuggestionRequest feedback(String message, String contact) {
        return new SuggestionRequest("feedback", "/", message, null, null, null, contact, null);
    }

    private static SuggestionRequest product(String product, String store, String url, String message) {
        return new SuggestionRequest("product", "/productos", message, product, store, url, null, null);
    }

    @Test
    void anonymousFeedbackIsSavedWithTheCountryOnly() {
        ResponseEntity<Void> response = controller.create(feedback("  Me encanta  ", "   "), http);
        assertThat(response.getStatusCode().value()).isEqualTo(201);
        assertThat(saved).containsExactly(new Clean("feedback", "/", "Me encanta", null, null, null, null));
        assertThat(countries).containsExactly("España");
    }

    @Test
    void feedbackKeepsTheContactWhenGiven() {
        controller.create(feedback("Falta un tema", "@ana"), http);
        assertThat(saved.get(0).contact()).isEqualTo("@ana");
    }

    @Test
    void productProposalWithAndWithoutLink() {
        assertThat(controller.create(product("Queso fresco Hacendado", "Mercadona", "https://tienda.mercadona.es/product/1/", null), http)
                .getStatusCode().value()).isEqualTo(201);
        assertThat(controller.create(product("Yogur griego", null, null, "Sin gomas"), http).getStatusCode().value()).isEqualTo(201);
        assertThat(saved).hasSize(2);
        assertThat(saved.get(0).message()).isEmpty();
        assertThat(saved.get(0).url()).startsWith("https://");
        assertThat(saved.get(1).store()).isNull();
    }

    @Test
    void honeypotAnswersNoContentAndSavesNothing() {
        SuggestionRequest bot = new SuggestionRequest("feedback", "/", "spam spam", null, null, null, null, "http://spam");
        assertThat(controller.create(bot, http).getStatusCode().value()).isEqualTo(204);
        assertThat(saved).isEmpty();
    }

    @Test
    void invalidRequestsAreRejected() {
        controller = controllerWith(new RateLimiter(1000, Duration.ofHours(1), 1000, Clock.systemUTC()));
        assertThat(controller.create(null, http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(new SuggestionRequest("otro", null, "hola", null, null, null, null, null), http)
                .getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(feedback("ab", null), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(feedback("x".repeat(2001), null), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(feedback("hola", "c".repeat(151)), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(product("a", null, null, null), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(product("Producto", "s".repeat(101), null, null), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(product("Producto", null, "ftp://x.com", null), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(product("Producto", null, "javascript:alert(1)", null), http).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.create(product("Producto", null, "https://x.com/" + "a".repeat(500), null), http)
                .getStatusCode().value()).isEqualTo(400);
        assertThat(saved).isEmpty();
    }

    @Test
    void fourthSubmissionInAnHourIsRateLimited() {
        controller = controllerWith(new RateLimiter(3, Duration.ofHours(1), 10, 50, Clock.systemUTC()));
        for (int i = 0; i < 3; i++) {
            assertThat(controller.create(feedback("mensaje " + i, null), http).getStatusCode().value()).isEqualTo(201);
        }
        assertThat(controller.create(feedback("uno más", null), http).getStatusCode().value()).isEqualTo(429);
        assertThat(saved).hasSize(3);
    }

    @Test
    void invalidRequestsDoNotSpendTheQuota() {
        controller = controllerWith(new RateLimiter(3, Duration.ofHours(1), 10, 50, Clock.systemUTC()));
        for (int i = 0; i < 10; i++) {
            assertThat(controller.create(feedback("ab", null), http).getStatusCode().value()).isEqualTo(400);
        }
        for (int i = 0; i < 3; i++) {
            assertThat(controller.create(feedback("mensaje válido " + i, null), http).getStatusCode().value()).isEqualTo(201);
        }
        assertThat(saved).hasSize(3);
    }

    @Test
    void crossSiteRequestsAreForbiddenAndSameOriginAllowed() {
        MockHttpServletRequest crossSite = new MockHttpServletRequest();
        crossSite.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(controller.create(feedback("desde otra web", null), crossSite).getStatusCode().value()).isEqualTo(403);
        assertThat(saved).isEmpty();
        MockHttpServletRequest sameOrigin = new MockHttpServletRequest();
        sameOrigin.addHeader("Sec-Fetch-Site", "same-origin");
        assertThat(controller.create(feedback("desde nuestra web", null), sameOrigin).getStatusCode().value()).isEqualTo(201);
        assertThat(saved).hasSize(1);
    }

    @Test
    void fullQueueRejectsNewSuggestions() {
        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.7");
        SuggestionController.Store full = new SuggestionController.Store() {
            @Override
            public void save(Clean suggestion, String country) {
                saved.add(suggestion);
            }

            @Override
            public long pendingCount() {
                return SuggestionController.MAX_PENDING;
            }
        };
        SuggestionController c = new SuggestionController(full, clientInfo, mock(GeoLocator.class),
                new RateLimiter(3, Duration.ofHours(1), 10, 50, Clock.systemUTC()));
        assertThat(c.create(feedback("buzón lleno", null), http).getStatusCode().value()).isEqualTo(429);
        assertThat(saved).isEmpty();
    }

    private final List<List<SuggestionController.Photo>> savedPhotos = new ArrayList<>();

    private SuggestionController photoController(RateLimiter limiter) {
        ClientInfo clientInfo = mock(ClientInfo.class);
        when(clientInfo.ip(any())).thenReturn("203.0.113.7");
        GeoLocator geo = mock(GeoLocator.class);
        when(geo.country(any())).thenReturn("España");
        return new SuggestionController(new SuggestionController.Store() {
            @Override
            public void save(Clean suggestion, String country) {
                saved.add(suggestion);
            }

            @Override
            public void save(Clean suggestion, String country, List<SuggestionController.Photo> photos) {
                saved.add(suggestion);
                savedPhotos.add(photos);
            }
        }, clientInfo, geo, limiter);
    }

    private static MockMultipartFile image(String name, byte[] head, int size) {
        byte[] data = new byte[Math.max(size, head.length)];
        System.arraycopy(head, 0, data, 0, head.length);
        return new MockMultipartFile("photos", name, "application/octet-stream", data);
    }

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0, 1};
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};
    private static final byte[] WEBP = {'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P'};

    private ResponseEntity<Void> multipart(SuggestionController c, String kind, String product, String website, MockMultipartFile... photos) throws Exception {
        return c.createMultipart(kind, "/productos", null, product, "Mercadona", null, null, website, List.of(photos), http);
    }

    @Test
    void photosWithoutProductNameAreSavedAsFoto() throws Exception {
        SuggestionController c = photoController(new RateLimiter(5, Duration.ofHours(1), 200, Clock.systemUTC()));
        assertThat(multipart(c, "product", null, null, image("a.jpg", JPEG, 200), image("b.webp", WEBP, 300)).getStatusCode().value()).isEqualTo(201);
        assertThat(saved.get(0).product()).isEqualTo("[Foto]");
        assertThat(savedPhotos.get(0)).extracting(SuggestionController.Photo::contentType).containsExactly("image/jpeg", "image/webp");
        assertThat(multipart(c, "product", "Queso", null, image("c.png", PNG, 100)).getStatusCode().value()).isEqualTo(201);
        assertThat(savedPhotos.get(1).get(0).contentType()).isEqualTo("image/png");
    }

    @Test
    void invalidPhotosAreRejected() throws Exception {
        SuggestionController c = photoController(new RateLimiter(5, Duration.ofHours(1), 200, Clock.systemUTC()));
        assertThat(multipart(c, "product", "Queso", null, image("a.jpg", JPEG, 10), image("b.jpg", JPEG, 10), image("c.jpg", JPEG, 10))
                .getStatusCode().value()).isEqualTo(400);
        assertThat(multipart(c, "product", "Queso", null, image("doc.pdf", new byte[] {'%', 'P', 'D', 'F', '-', '1'}, 50))
                .getStatusCode().value()).isEqualTo(400);
        assertThat(multipart(c, "product", "Queso", null, image("x.jpg", new byte[] {1, 2, 3, 4}, 50)).getStatusCode().value()).isEqualTo(400);
        assertThat(multipart(c, "feedback", "Queso", null, image("a.jpg", JPEG, 10)).getStatusCode().value()).isEqualTo(400);
        assertThat(multipart(c, "product", "Queso", null, image("big.jpg", JPEG, SuggestionController.MAX_PHOTO_BYTES + 1))
                .getStatusCode().value()).isEqualTo(400);
        assertThat(saved).isEmpty();
    }

    @Test
    void multipartWithoutPhotosKeepsTheStrictRules() throws Exception {
        SuggestionController c = photoController(new RateLimiter(5, Duration.ofHours(1), 200, Clock.systemUTC()));
        assertThat(multipart(c, "product", null, null).getStatusCode().value()).isEqualTo(400);
        assertThat(multipart(c, "product", "Yogur griego", null).getStatusCode().value()).isEqualTo(201);
    }

    @Test
    void multipartHoneypotCrossSiteAndRateLimit() throws Exception {
        SuggestionController c = photoController(new RateLimiter(1, Duration.ofHours(1), 200, Clock.systemUTC()));
        assertThat(multipart(c, "product", "Queso", "http://spam", image("a.jpg", JPEG, 10)).getStatusCode().value()).isEqualTo(204);
        assertThat(saved).isEmpty();
        MockHttpServletRequest crossSite = new MockHttpServletRequest();
        crossSite.addHeader("Sec-Fetch-Site", "cross-site");
        assertThat(c.createMultipart("product", null, null, "Queso", null, null, null, null, List.of(image("a.jpg", JPEG, 10)), crossSite)
                .getStatusCode().value()).isEqualTo(403);
        assertThat(multipart(c, "product", "Queso", null, image("a.jpg", JPEG, 10)).getStatusCode().value()).isEqualTo(201);
        assertThat(multipart(c, "product", "Queso 2", null, image("a.jpg", JPEG, 10)).getStatusCode().value()).isEqualTo(429);
    }
}
