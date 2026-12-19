package com.applytrack.auth.application.port.out;
import java.util.UUID;
public interface IdentityStore { UUID findOrCreate(String provider, String subject); }
