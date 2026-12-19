package com.ragpeat.web;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Cabeceras de seguridad en todas las respuestas. Son instrucciones para el navegador del usuario:
 * no cambian lo que hace la página, pero le cierran puertas a un atacante.
 *
 *  - Content-Security-Policy: la página solo puede cargar scripts, estilos, fuentes e imágenes de
 *    nuestro propio dominio. Si alguien lograra colar HTML en una respuesta (no debería: app.js lo
 *    escapa todo), un <script> o un <img> hacia otra web no se ejecutaría. frame-ancestors 'none'
 *    impide que otra web nos meta dentro de un iframe para engañar al usuario (clickjacking).
 *  - X-Content-Type-Options: el navegador no "adivina" el tipo de un archivo; usa el que decimos.
 *  - Referrer-Policy: al pulsar un enlace a raypeat.com solo viaja nuestro dominio, no la URL completa.
 *  - Permissions-Policy: la página no puede pedir ubicación, ni cámara (salvo /productos, para el escáner de códigos
 *    de barras, y solo nuestra propia web). El micrófono, solo nuestra propia web
 *    (self: el botón de preguntar por voz), nunca algo incrustado de otro sitio; y el navegador pregunta antes.
 *  - Cache-Control: no-store en /api/admin: las conversaciones del panel no se quedan en ninguna caché.
 *
 * El HTTPS obligatorio (Strict-Transport-Security) lo pone Caddy, que es quien sirve el HTTPS.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class SecurityHeadersFilter extends OncePerRequestFilter {

    static final String CSP = String.join("; ",
            "default-src 'self'",
            "img-src 'self' data:",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'self'",
            "frame-ancestors 'none'");

    /** Only an explicit label request can fetch an OFF photo. Product cards stay first-party. */
    static final String CSP_SHOP = String.join("; ",
            "default-src 'self'",
            "img-src 'self' data:",
            "connect-src 'self' https://images.openfoodfacts.org",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'self'",
            "frame-ancestors 'none'");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String uri = request.getRequestURI();
        boolean shop = uri.equals("/productos") || uri.equals("/productos/") || uri.equals("/productos.html")
                || uri.equals("/en/products") || uri.equals("/en/products/") || uri.equals("/en/products.html");
        String policy = shop ? CSP_SHOP : CSP;
        if (uri.equals("/vendor/ocr/worker.min.js")) {
            policy += "; script-src 'self' 'wasm-unsafe-eval'";
        }
        response.setHeader("Content-Security-Policy", policy);
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        response.setHeader("Permissions-Policy",
                shop ? "camera=(self), microphone=(self), geolocation=()" : "camera=(), microphone=(self), geolocation=()");
        if (uri.startsWith("/api/admin/") || uri.equals("/mcp") || uri.equals("/mcp/")) {
            response.setHeader("Cache-Control", "no-store");
        }
        chain.doFilter(request, response);
    }
}
