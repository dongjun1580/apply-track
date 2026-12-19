package com.applytrack.jobextraction.application;
import com.applytrack.applications.domain.Deadline;
import java.util.List;
public record ExtractionCandidate(String sourceUrl,String companyName,String postingTitle,String jobDescription,String qualifications,Deadline deadline,Boolean active,String deadlineLabel,List<String> missingFields,List<String> warnings,boolean reviewRequired) {
}
