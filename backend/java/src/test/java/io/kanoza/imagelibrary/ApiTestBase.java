package io.kanoza.imagelibrary;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
@AutoConfigureMockMvc
abstract class ApiTestBase {
    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry registry) {
        registry.add("LOCAL_ROOT", () -> Support.SAMPLES.toString());
        registry.add("CORS_ORIGINS", () -> "http://site.test");
    }
}
