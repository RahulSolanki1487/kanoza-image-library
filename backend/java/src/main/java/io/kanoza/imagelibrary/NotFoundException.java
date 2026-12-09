package io.kanoza.imagelibrary;

/** The folder or image does not exist (or is not an image). */
public class NotFoundException extends RuntimeException {
    public NotFoundException(String message) {
        super(message);
    }
}
