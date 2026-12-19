package com.applytrack.applications.application;
import java.util.UUID;
import java.net.URI;
import com.applytrack.applications.domain.Deadline;
public record ApplicationInput(UUID requestId,String companyName,String postingTitle,String sourceUrl,String jobDescription,String qualifications,String memo,Deadline deadline) {
 public ApplicationInput {
  if(requestId==null) throw new IllegalArgumentException("requestId required");
  companyName=required(companyName,200); postingTitle=required(postingTitle,300);
  sourceUrl=optional(sourceUrl,4096);jobDescription=optional(jobDescription,20000);qualifications=optional(qualifications,20000);memo=optional(memo,10000);
  if(sourceUrl!=null){var u=URI.create(sourceUrl);if(u.getHost()==null||u.getUserInfo()!=null||!("https".equalsIgnoreCase(u.getScheme())||"http".equalsIgnoreCase(u.getScheme())))throw new IllegalArgumentException("Invalid source URL");}
  if(deadline==null)deadline=Deadline.unknown();
  if(deadline.closesAt()!=null)deadline=Deadline.atTime(deadline.closesAt().withOffsetSameInstant(java.time.ZoneOffset.UTC).withNano(deadline.closesAt().getNano()/1000*1000));
 }
 private static String required(String s,int max){s=optional(s,max);if(s==null)throw new IllegalArgumentException("Required field");return s;}
 private static String optional(String s,int max){if(s==null)return null;s=s.strip();if(s.length()>max)throw new IllegalArgumentException("Field too long");return s.isEmpty()?null:s;}
}
