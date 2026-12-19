package com.applytrack.auth.application;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.auth.application.port.out.IdentityStore;
import java.util.UUID;
public final class IdentityLinkService implements LinkExternalIdentity {
    private final IdentityStore store;
    public IdentityLinkService(IdentityStore store) { this.store=store; }
    public UUID link(String provider,String subject) {
        if (!"google".equals(provider) || subject==null || subject.isBlank() || subject.length()>255)
            throw new IllegalArgumentException("Invalid verified identity");
        return store.findOrCreate(provider,subject);
    }
}
