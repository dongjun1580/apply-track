package com.applytrack.applications.application;
public final class ApplicationFailure {
    private ApplicationFailure(){
    }
    public static class Missing extends RuntimeException{
    }
    public static class Conflict extends RuntimeException{
    }
}
