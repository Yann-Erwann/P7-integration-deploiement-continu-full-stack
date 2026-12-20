package com.openclassroom.devops.orion.microcrm;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "server.address=127.0.0.1")
class CorsIntegrationTest {

    private static final HttpClient CLIENT = HttpClient.newHttpClient();
    private static final String ALLOW_ORIGIN = "Access-Control-Allow-Origin";

    @LocalServerPort
    private int port;

    @ParameterizedTest
    @CsvSource({
        "http://localhost:4200, /persons, POST",
        "http://127.0.0.1:4200, /persons/1, PUT",
        "http://localhost:4200, /organizations/1, PUT",
        "http://127.0.0.1:4200, /organizations/1/persons, PUT",
        "http://localhost:4200, /persons/1/organizations/1, DELETE"
    })
    void acceptsAngularPreflight(String origin, String path, String method) throws IOException, InterruptedException {
        var response = CLIENT.send(preflight(origin, path, method), HttpResponse.BodyHandlers.discarding());

        assertEquals(200, response.statusCode());
        assertEquals(List.of(origin), response.headers().allValues(ALLOW_ORIGIN));
        assertTrue(response.headers().firstValue("Access-Control-Allow-Methods").orElseThrow().contains(method));
        assertTrue(response.headers().firstValue("Access-Control-Allow-Credentials").isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://example.invalid", "http://localhost:4201", "null"})
    void rejectsUntrustedReadAndWrite(String origin) throws IOException, InterruptedException {
        for (var request : List.of(request(origin, "/persons").GET().build(),
                preflight(origin, "/organizations/1", "PUT"))) {
            var response = CLIENT.send(request, HttpResponse.BodyHandlers.discarding());
            assertEquals(403, response.statusCode());
            assertTrue(response.headers().firstValue(ALLOW_ORIGIN).isEmpty());
        }
    }

    @Test
    void rejectsEmptyConfiguration() {
        assertThrows(IllegalArgumentException.class, () -> new SpringDataRestCustomization(List.of()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"*", "https://*.example.org", "https://user@example.org", "https://example.org/path",
            "ftp://example.org", "http://localhost:0", "http://localhost:65536"})
    void rejectsInvalidOriginConfiguration(URI origin) {
        var origins = List.of(origin);
        assertThrows(IllegalArgumentException.class, () -> new SpringDataRestCustomization(origins));
    }

    private HttpRequest.Builder request(String origin, String path) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(5))
                .header("Origin", origin);
    }

    private HttpRequest preflight(String origin, String path, String method) {
        return request(origin, path)
                .method("OPTIONS", HttpRequest.BodyPublishers.noBody())
                .header("Access-Control-Request-Method", method)
                .header("Access-Control-Request-Headers", "content-type")
                .build();
    }
}
