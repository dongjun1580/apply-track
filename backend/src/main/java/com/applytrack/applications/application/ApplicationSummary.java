package com.applytrack.applications.application;
import java.util.UUID;
import java.time.OffsetDateTime;
import com.applytrack.applications.domain.Deadline;
public record ApplicationSummary(UUID id,String companyName,String postingTitle,Deadline deadline,String submissionStatus,long revision,OffsetDateTime createdAt,OffsetDateTime updatedAt){
}
