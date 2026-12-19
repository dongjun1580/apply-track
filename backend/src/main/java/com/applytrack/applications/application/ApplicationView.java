package com.applytrack.applications.application;
import java.util.UUID;
import java.time.OffsetDateTime;
import com.applytrack.applications.domain.Deadline;
public record ApplicationView(UUID id,String companyName,String postingTitle,String sourceUrl,String jobDescription,String qualifications,String memo,Deadline deadline,String submissionStatus,long revision,OffsetDateTime createdAt,OffsetDateTime updatedAt){
}
