package com.applytrack.applications.adapter.persistence;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.*;
public interface ApplicationRepository extends JpaRepository<ApplicationEntity,UUID>{
    Optional<ApplicationEntity> findByOwnerIdAndRequestId(UUID owner,UUID request);
    Optional<ApplicationEntity> findByIdAndOwnerIdAndTrashedAtIsNull(UUID id,UUID owner);
    Page<ApplicationEntity> findByOwnerIdAndTrashedAtIsNull(UUID owner,Pageable page);
    Page<ApplicationEntity> findByOwnerIdAndTrashedAtIsNullAndSubmissionStatus(UUID owner,String status,Pageable page);
}
