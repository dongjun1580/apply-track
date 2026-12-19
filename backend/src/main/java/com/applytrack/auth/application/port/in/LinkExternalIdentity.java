package com.applytrack.auth.application.port.in;
import java.util.UUID;
public interface LinkExternalIdentity { UUID link(String provider, String subject); }
