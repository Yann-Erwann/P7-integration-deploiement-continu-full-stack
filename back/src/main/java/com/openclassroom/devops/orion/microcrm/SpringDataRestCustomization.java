package com.openclassroom.devops.orion.microcrm;

import java.net.URI;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.rest.core.config.RepositoryRestConfiguration;
import org.springframework.data.rest.webmvc.config.RepositoryRestConfigurer;
import org.springframework.util.Assert;
import org.springframework.web.servlet.config.annotation.CorsRegistry;

@Configuration(proxyBeanMethods = false)
public class SpringDataRestCustomization implements RepositoryRestConfigurer {

    private final String[] allowedOrigins;

    public SpringDataRestCustomization(@Value("${microcrm.cors.allowed-origins}") List<URI> origins) {
        Assert.notEmpty(origins, "Configure at least one trusted CORS origin");
        allowedOrigins = origins.stream().map(SpringDataRestCustomization::trustedOrigin).toArray(String[]::new);
    }

    private static String trustedOrigin(URI origin) {
        Assert.isTrue("https".equals(origin.getScheme()) || "http".equals(origin.getScheme()),
                "CORS origins must use HTTP or HTTPS");
        Assert.isTrue(origin.getHost() != null && origin.getUserInfo() == null
                && origin.getPort() != 0 && origin.getPort() <= 65535
                && origin.toString().equals(origin.getScheme() + "://" + origin.getRawAuthority()),
                "CORS origins must contain an exact host and optional port only");
        return origin.toString();
    }

    @Override
    public void configureRepositoryRestConfiguration(RepositoryRestConfiguration config, CorsRegistry cors) {
        config.exposeIdsFor(Person.class, Organization.class);
        cors.addMapping("/**")
                .allowedOrigins(allowedOrigins)
                .allowedMethods("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE")
                .allowedHeaders("Content-Type", "Accept")
                .allowCredentials(false)
                .maxAge(3600);
    }
}
