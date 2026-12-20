package com.applytrack.applications.adapter.persistence;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
import com.applytrack.applications.application.ApplicationInput;
import com.applytrack.applications.domain.Deadline;
@Entity @Table(name="job_application")
public class ApplicationEntity {
    @Id public UUID id;
    @Column(length=64) public String registrationFingerprint;
    public UUID ownerId;
    public UUID requestId;
    @Column(length=200) public String companyName;
    @Column(length=300) public String postingTitle;
    @Column(length=4096) public String sourceUrl;
    @Column(columnDefinition="text") public String jobDescription;
    @Column(columnDefinition="text") public String qualifications;
    @Column(columnDefinition="text") public String memo;
    @Column(length=16) public String deadlineKind;
    public LocalDate deadlineDate;
    public OffsetDateTime deadlineClosesAt;
    @Column(length=16) public String submissionStatus;
    public LocalDate submittedOn;
    @Column(length=200) public String submittedCompanyName;
    @Column(length=300) public String submittedPostingTitle;
    @Column(length=4096) public String submittedSourceUrl;
    @Column(columnDefinition="text") public String submittedJobDescription;
    @Column(columnDefinition="text") public String submittedQualifications;
    @Version public Long revision;
    public OffsetDateTime trashedAt;
    public OffsetDateTime createdAt;
    public OffsetDateTime updatedAt;
    public ApplicationEntity(){
    }
    public ApplicationEntity(UUID owner,ApplicationInput in){
        id=UUID.randomUUID();
        registrationFingerprint=in.fingerprint();
        ownerId=owner;
        requestId=in.requestId();
        companyName=in.companyName();
        postingTitle=in.postingTitle();
        sourceUrl=in.sourceUrl();
        jobDescription=in.jobDescription();
        qualifications=in.qualifications();
        memo=in.memo();
        deadlineKind=in.deadline().kind().name();
        deadlineDate=in.deadline().date();
        deadlineClosesAt=in.deadline().closesAt();
        submissionStatus="PREPARING";
        createdAt=OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        updatedAt=createdAt;
    }
    public ApplicationInput input(){
        return new ApplicationInput(requestId,companyName,postingTitle,sourceUrl,jobDescription,qualifications,memo,new Deadline(Deadline.Kind.valueOf(deadlineKind),deadlineDate,deadlineClosesAt));
    }
}
