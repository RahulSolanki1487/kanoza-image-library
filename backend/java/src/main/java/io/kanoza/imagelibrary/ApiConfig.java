package io.kanoza.imagelibrary;

import io.kanoza.imagelibrary.stores.ImageStore;
import java.time.Clock;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class ApiConfig implements WebMvcConfigurer {
    private final Settings settings;

    public ApiConfig(Environment environment) {
        this.settings = Settings.from(environment::getProperty);
    }

    @Bean
    Settings settings() {
        return settings;
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    ImageStore imageStore(Settings settings, Clock clock) {
        return StoreFactory.build(settings, clock);
    }

    @Bean
    ImageService imageService(ImageStore store, Settings settings) {
        return new ImageService(store, settings.pageSize());
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(settings.corsOrigins().toArray(String[]::new))
                .allowedMethods("GET", "OPTIONS")
                .allowedHeaders("*")
                .allowCredentials(true);
    }

    @RestControllerAdvice
    static class Errors {
        @ExceptionHandler(BadPathException.class)
        ResponseEntity<Map<String, String>> badPath(BadPathException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        }

        @ExceptionHandler(NotFoundException.class)
        ResponseEntity<Map<String, String>> notFound(NotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        }
    }
}
