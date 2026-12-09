package io.kanoza.imagelibrary;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

class AppTest extends ApiTestBase {
    @Autowired MockMvc mvc;

    @ParameterizedTest
    @ValueSource(strings = {"../etc", "a/../..", "a\\b"})
    void badPathsAre400WithAPlainMessage(String path) throws Exception {
        mvc.perform(get("/api/images").param("path", path)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error", is("Invalid path.")));
    }

    @Test
    void missingFolderAndImageAre404() throws Exception {
        mvc.perform(get("/api/images").param("path", "missing")).andExpect(status().isNotFound()).andExpect(jsonPath("$.error", is("Folder not found.")));
        mvc.perform(get("/api/images/item").param("id", "missing.jpg")).andExpect(status().isNotFound());
        mvc.perform(get("/api/images/file").param("path", "notes.txt")).andExpect(status().isNotFound());
        mvc.perform(get("/api/images/file").param("path", "../x")).andExpect(status().isBadRequest());
    }

    @Test
    void junkNumbersFallBackToDefaults() throws Exception {
        // -4 is clamped to the minimum
        mvc.perform(get("/api/images").param("page", "x").param("pageSize", "-4"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.page", is(1))).andExpect(jsonPath("$.pageSize", is(1)));
    }

    @Test
    void onlyGetIsAllowed() throws Exception {
        mvc.perform(post("/api/images")).andExpect(status().isMethodNotAllowed());
        mvc.perform(put("/api/images")).andExpect(status().isMethodNotAllowed());
        mvc.perform(delete("/api/images")).andExpect(status().isMethodNotAllowed());
        mvc.perform(patch("/api/images")).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void itemReturnsOneImage() throws Exception {
        mvc.perform(get("/api/images/item").param("id", "nature/aurora.jpg"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id", is("nature/aurora.jpg")))
                .andExpect(jsonPath("$.contentType", is("image/jpeg"))).andExpect(jsonPath("$.sizeBytes").isNumber());
    }

    @Test
    void corsAllowsTheConfiguredOriginOnly() throws Exception {
        mvc.perform(get("/api/images").header("Origin", "http://site.test"))
                .andExpect(header().string("Access-Control-Allow-Origin", "http://site.test"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
        mvc.perform(get("/api/images").header("Origin", "http://evil.test")).andExpect(status().isForbidden());
    }

    @Test
    void searchThroughTheApp() throws Exception {
        mvc.perform(get("/api/images").param("path", "nature").param("q", "CAN"))
                .andExpect(jsonPath("$.items", hasSize(1))).andExpect(jsonPath("$.items[0].id", is("nature/canyon.png")))
                .andExpect(jsonPath("$.folders", hasSize(0)));
    }

    @Test
    void errorsNeverEchoTheServerPath() throws Exception {
        mvc.perform(get("/api/images").param("path", "missing")).andExpect(jsonPath("$.error", not(containsString(Support.ROOT.toString()))));
    }
}
