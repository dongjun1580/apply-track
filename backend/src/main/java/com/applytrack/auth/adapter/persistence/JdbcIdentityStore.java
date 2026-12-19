package com.applytrack.auth.adapter.persistence;

import com.applytrack.auth.application.port.out.IdentityStore;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;

@Component
public class JdbcIdentityStore implements IdentityStore {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;
    public JdbcIdentityStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.transaction = new TransactionTemplate(manager);
        this.transaction.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.transaction.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }
    public UUID findOrCreate(String provider, String subject) {
        if (!"google".equals(provider) || subject == null || subject.isBlank() || subject.length() > 255)
            throw new IllegalArgumentException("Invalid verified identity");
        return transaction.execute(status -> {
            var existing = find(provider, subject);
            if (existing != null) return existing;
            UUID candidate = UUID.randomUUID();
            jdbc.update("insert into app_user(id) values (?)", candidate);
            int inserted = jdbc.update("insert into external_identity(provider,subject,user_id) values (?,?,?) on conflict (provider,subject) do nothing", provider, subject, candidate);
            if (inserted == 1) return candidate;
            jdbc.update("delete from app_user where id=?", candidate);
            UUID winner = find(provider, subject);
            if (winner == null) throw new IllegalStateException("Identity linking failed");
            return winner;
        });
    }
    private UUID find(String provider, String subject) {
        var ids = jdbc.query("select user_id from external_identity where provider=? and subject=?", (row, index) -> row.getObject(1, UUID.class), provider, subject);
        return ids.isEmpty() ? null : ids.getFirst();
    }
}
