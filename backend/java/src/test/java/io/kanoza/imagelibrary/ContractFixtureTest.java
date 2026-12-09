package io.kanoza.imagelibrary;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class ContractFixtureTest extends ApiTestBase {
    private static final ObjectMapper JSON = new ObjectMapper();
    // Cursor paging and signed URLs describe cloud-backed servers; auth is not part of this sample.
    private static final Set<String> CLOUD_ONLY = Set.of("list-cursor", "item-refresh", "error-expired", "error-unauthorised");

    @Autowired MockMvc mvc;

    static Stream<JsonNode> fixtures() {
        return Support.fixtureFiles().stream().map(ContractFixtureTest::read).filter(f -> !CLOUD_ONLY.contains(f.get("name").asText()));
    }

    private static JsonNode read(Path file) {
        try {
            return JSON.readTree(Files.readString(file));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Every field in {@code expected} must appear in {@code actual}; extra fields on the server side are fine. */
    static List<String> missing(JsonNode actual, JsonNode expected, String at) {
        List<String> problems = new ArrayList<>();
        if (expected.isArray()) {
            if (!actual.isArray() || actual.size() != expected.size()) return List.of(at + ": expected " + expected.size() + " entries");
            for (int i = 0; i < expected.size(); i++) problems.addAll(missing(actual.get(i), expected.get(i), at + "[" + i + "]"));
        } else if (expected.isObject()) {
            if (!actual.isObject()) return List.of(at + ": expected an object");
            expected.fields().forEachRemaining(e -> problems.addAll(missing(actual.path(e.getKey()), e.getValue(), at + "." + e.getKey())));
        } else if (!expected.equals(actual)) {
            problems.add(at + ": expected " + expected + ", got " + actual);
        }
        return problems;
    }

    @Test
    void theSharedFixturesAreFound() {
        assertTrue(Support.fixtureFiles().size() >= 10);
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("fixtures")
    void replaysFixture(JsonNode fixture) throws Exception {
        JsonNode request = fixture.get("request");
        MockHttpServletRequestBuilder builder = get(request.get("path").asText());
        request.get("query").fields().forEachRemaining(q -> builder.param(q.getKey(), q.getValue().asText()));
        var response = mvc.perform(builder).andReturn().getResponse();
        assertEquals(fixture.get("response").get("status").asInt(), response.getStatus());
        assertEquals(List.of(), missing(JSON.readTree(response.getContentAsString()), fixture.get("response").get("body"), ""));
    }
}
