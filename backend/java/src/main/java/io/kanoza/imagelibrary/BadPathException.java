package io.kanoza.imagelibrary;

/** The client sent a path that is malformed or tries to leave the root. */
public class BadPathException extends RuntimeException {
    public BadPathException() {
        super("Invalid path.");
    }
}
