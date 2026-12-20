package com.applytrack.files.adapter.persistence;

import com.applytrack.files.application.FileFailure;
import com.applytrack.files.application.FileInfo;
import com.applytrack.files.application.FileStore;
import com.applytrack.files.application.StoredFile;
import com.applytrack.files.domain.FileStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

public class JdbcFileStore implements FileStore {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcFileStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public Optional<StoredFile> findByOwnerAndRequest(UUID ownerId, UUID requestId) {
        var rows = jdbc.query("""
                select id, owner_id, request_id, original_name, storage_key, status,
                       size_bytes, media_type, sha256, created_at
                  from file_asset
                 where owner_id=? and request_id=?
                """, this::map, ownerId, requestId);
        return rows.stream().findFirst();
    }

    public Optional<StoredFile> findOwned(UUID ownerId, UUID fileId) {
        var rows = jdbc.query("""
                select id, owner_id, request_id, original_name, storage_key, status,
                       size_bytes, media_type, sha256, created_at
                  from file_asset
                 where owner_id=? and id=?
                """, this::map, ownerId, fileId);
        return rows.stream().findFirst();
    }

    public StoredFile reserve(UUID ownerId, UUID requestId, String originalName, String storageKey) {
        UUID id = UUID.randomUUID();
        try {
            write.executeWithoutResult(status -> jdbc.update("""
                    insert into file_asset(id, owner_id, request_id, original_name, storage_key, status)
                    values (?, ?, ?, ?, ?, 'UPLOADING')
                    """, id, ownerId, requestId, originalName, storageKey));
        } catch (DuplicateKeyException error) {
            throw new DuplicateRequest();
        } catch (DataIntegrityViolationException error) {
            if (isUniqueViolation(error)) {
                throw new DuplicateRequest();
            }
            throw FileFailure.storageUnavailable();
        }
        return findOwned(ownerId, id).orElseThrow(FileFailure::storageUnavailable);
    }

    public FileInfo markReady(UUID ownerId, UUID fileId, String mediaType, long size, String sha256) {
        FileInfo ready = write.execute(status -> {
            var rows = jdbc.query("""
                    update file_asset
                       set status='READY', size_bytes=?, media_type=?, sha256=?, ready_at=CURRENT_TIMESTAMP
                     where id=? and owner_id=? and status='UPLOADING'
                    returning id, original_name, media_type, size_bytes, created_at
                    """, (row, index) -> new FileInfo(
                    row.getObject("id", UUID.class),
                    row.getString("original_name"),
                    row.getString("media_type"),
                    row.getLong("size_bytes"),
                    row.getTimestamp("created_at").toInstant()
            ), size, mediaType, sha256, fileId, ownerId);
            return rows.isEmpty() ? null : rows.getFirst();
        });
        if (ready == null) {
            throw FileFailure.storageUnavailable();
        }
        return ready;
    }

    public void markFailed(UUID ownerId, UUID fileId) {
        write.executeWithoutResult(status -> jdbc.update("""
                update file_asset
                   set status='FAILED'
                 where id=? and owner_id=? and status='UPLOADING'
                """, fileId, ownerId));
    }

    private StoredFile map(ResultSet row, int index) throws SQLException {
        Timestamp created = row.getTimestamp("created_at");
        Instant createdAt = created == null ? Instant.EPOCH : created.toInstant();
        Long size = row.getObject("size_bytes") == null ? null : row.getLong("size_bytes");
        return new StoredFile(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getString("original_name"),
                row.getString("storage_key"),
                FileStatus.valueOf(row.getString("status")),
                size,
                row.getString("media_type"),
                row.getString("sha256"),
                createdAt
        );
    }

    private static boolean isUniqueViolation(Throwable error) {
        while (error != null) {
            if (error instanceof DuplicateKeyException) {
                return true;
            }
            String message = error.getMessage();
            if (message != null && (message.contains("file_asset_owner_id_request_id_key")
                    || message.contains("duplicate key")
                    || message.contains("unique constraint"))) {
                return true;
            }
            error = error.getCause();
        }
        return false;
    }
}
