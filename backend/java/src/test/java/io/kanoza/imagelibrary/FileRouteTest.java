package io.kanoza.imagelibrary;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

class FileRouteTest extends ApiTestBase {
    @Autowired MockMvc mvc;

    @Test
    void servesTheWholeFileWithValidators() throws Exception {
        var response = mvc.perform(get("/api/images/file").param("path", "nature/aurora.jpg"))
                .andExpect(status().isOk()).andExpect(content().contentType("image/jpeg"))
                .andExpect(header().string("Accept-Ranges", "bytes")).andExpect(header().string("ETag", startsWith("\"")))
                .andReturn().getResponse();
        byte[] bytes = response.getContentAsByteArray();
        assertEquals((byte) 0xFF, bytes[0]);
        assertEquals((byte) 0xD8, bytes[1]); // a real JPEG
        assertEquals(response.getContentLengthLong(), bytes.length);
    }

    @Test
    void servesAByteRange() throws Exception {
        byte[] whole = mvc.perform(get("/api/images/file").param("path", "nature/aurora.jpg")).andReturn().getResponse().getContentAsByteArray();
        var part = mvc.perform(get("/api/images/file").param("path", "nature/aurora.jpg").header(HttpHeaders.RANGE, "bytes=2-11"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Range", "bytes 2-11/" + whole.length))
                .andReturn().getResponse();
        assertArrayEquals(Arrays.copyOfRange(whole, 2, 12), part.getContentAsByteArray());
    }

    @Test
    void anUnsatisfiableRangeIs416() throws Exception {
        mvc.perform(get("/api/images/file").param("path", "logo.svg").header(HttpHeaders.RANGE, "bytes=99999-")).andExpect(status().isRequestedRangeNotSatisfiable());
    }

    @Test
    void eTagRevalidationGives304() throws Exception {
        String etag = mvc.perform(get("/api/images/file").param("path", "logo.svg")).andReturn().getResponse().getHeader("ETag");
        mvc.perform(get("/api/images/file").param("path", "logo.svg").header(HttpHeaders.IF_NONE_MATCH, etag)).andExpect(status().isNotModified());
    }

    @Test
    void svgHasItsOwnContentType() throws Exception {
        mvc.perform(get("/api/images/file").param("path", "logo.svg")).andExpect(header().string("Content-Type", containsString("image/svg+xml")));
    }
}
