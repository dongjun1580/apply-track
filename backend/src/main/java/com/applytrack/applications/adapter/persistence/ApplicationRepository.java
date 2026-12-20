package com.applytrack.applications.adapter.persistence;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ApplicationRepository extends JpaRepository<ApplicationEntity, UUID> {
    Optional<ApplicationEntity> findByOwnerIdAndRequestId(UUID owner, UUID request);

    Optional<ApplicationEntity> findByIdAndOwnerId(UUID id, UUID owner);

    Optional<ApplicationEntity> findByIdAndOwnerIdAndTrashedAtIsNull(UUID id, UUID owner);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select application from ApplicationEntity application where application.id = :id and application.ownerId = :ownerId")
    Optional<ApplicationEntity> lockOwned(@Param("id") UUID id, @Param("ownerId") UUID ownerId);

    Page<ApplicationEntity> findByOwnerIdAndTrashedAtIsNull(UUID owner, Pageable page);

    Page<ApplicationEntity> findByOwnerIdAndTrashedAtIsNullAndSubmissionStatus(UUID owner, String status, Pageable page);
}
