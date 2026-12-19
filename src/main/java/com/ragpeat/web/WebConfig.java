package com.ragpeat.web;

import java.util.concurrent.TimeUnit;

import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.web.filter.ShallowEtagHeaderFilter;
import org.springframework.web.servlet.LocaleResolver;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Para que el navegador nunca use una versión vieja de la página.
 *
 * El problema: dentro del .jar, Maven pone a todos los archivos la misma fecha fija (1-feb-1980)
 * para que las compilaciones sean reproducibles. El navegador pregunta "¿ha cambiado desde 1980?",
 * el servidor dice que no, y el navegador sigue usando la versión vieja aunque hayamos cambiado la web.
 *
 * La solución: un ETag, una "huella" calculada a partir del CONTENIDO del archivo. Si el archivo
 * cambia, la huella cambia y el navegador descarga la nueva versión; si no, recibe un 304 y no
 * descarga nada. (En application.properties además desactivamos el uso de la fecha.)
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    /**
     * Direcciones limpias: peatying.com/about en vez de /about.html. "forward" sirve el archivo sin
     * cambiar la dirección que ve el navegador (no es una redirección). /about.html sigue funcionando,
     * para no romper enlaces ya compartidos.
     */
    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addViewController("/about").setViewName("forward:/about.html");
        registry.addViewController("/about/").setViewName("forward:/about.html");
        registry.addViewController("/privacidad").setViewName("forward:/privacidad.html");
        registry.addViewController("/privacidad/").setViewName("forward:/privacidad.html");
        registry.addViewController("/como-funciona").setViewName("forward:/como-funciona.html");
        registry.addViewController("/como-funciona/").setViewName("forward:/como-funciona.html");
        registry.addViewController("/panel").setViewName("forward:/panel.html");
        registry.addViewController("/productos").setViewName("forward:/productos.html");
        registry.addViewController("/productos/").setViewName("forward:/productos.html");
        registry.addViewController("/en/products").setViewName("forward:/en/products.html");
        registry.addViewController("/en/products/").setViewName("forward:/en/products.html");
        // La versión en inglés: la misma app, con los textos en inglés (app.js mira <html lang>).
        registry.addViewController("/en").setViewName("forward:/en/index.html");
        registry.addViewController("/en/").setViewName("forward:/en/index.html");
        registry.addViewController("/en/about").setViewName("forward:/en/about.html");
        registry.addViewController("/en/about/").setViewName("forward:/en/about.html");
        registry.addViewController("/en/privacy").setViewName("forward:/en/privacy.html");
        registry.addViewController("/en/privacy/").setViewName("forward:/en/privacy.html");
        registry.addViewController("/en/how-it-works").setViewName("forward:/en/how-it-works.html");
        registry.addViewController("/en/how-it-works/").setViewName("forward:/en/how-it-works.html");
        // /privacy es donde agentes y validadores buscan la política de privacidad: lleva a la versión en inglés.
        registry.addRedirectViewController("/privacy", "/en/privacy").setStatusCode(HttpStatus.MOVED_PERMANENTLY);
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/vendor/**")
                .addResourceLocations("classpath:/static/vendor/")
                .setCacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic().immutable());
        registry.addResourceHandler("/fonts/**")
                .addResourceLocations("classpath:/static/fonts/")
                .setCacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic().immutable());
        registry.addResourceHandler("/productos/img/**")
                .addResourceLocations("classpath:/static/productos/img/")
                .setCacheControl(CacheControl.maxAge(7, TimeUnit.DAYS).cachePublic());
    }

    // El nombre "localeResolver" es el que busca DispatcherServlet; ver PageLocaleResolver.
    @Bean
    LocaleResolver localeResolver() {
        return new PageLocaleResolver();
    }

    @Bean
    FilterRegistrationBean<ShallowEtagHeaderFilter> etagFilter() {
        FilterRegistrationBean<ShallowEtagHeaderFilter> registration =
                new FilterRegistrationBean<>(new ShallowEtagHeaderFilter());
        // Solo los archivos de la página; la API del chat no lo necesita.
        // "/" NO va aquí: Spring la sirve reenviando internamente a index.html (un "forward"), y con
        // este filtro la respuesta salía vacía. Sin fecha ni huella, el navegador la pide entera
        // cada vez, que para un HTML tan pequeño no importa.
        registration.addUrlPatterns("/index.html", "/en/index.html", "/app.js", "/theme.js", "/visit.js", "/styles.css",
                "/about.html", "/en/about.html", "/about.js", "/privacidad.html", "/en/privacy.html",
                "/como-funciona.html", "/en/how-it-works.html", "/contact.js", "/panel.html", "/panel.js",
                "/robots.txt", "/sitemap.xml", "/img/*", "/productos.html", "/en/products.html",
                "/productos.js", "/productos/catalogo-es.json", "/productos/catalogo-us.json",
                "/scanner.webmanifest", "/en/scanner.webmanifest", "/label-reader.js");
        // /temas/* tampoco: /temas/azucar es otro forward (ver TopicPagesController) y saldría vacía.
        return registration;
    }
}
