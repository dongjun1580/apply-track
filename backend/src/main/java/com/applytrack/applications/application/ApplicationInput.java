package com.applytrack.applications.application;
import java.util.UUID;
import java.net.URI;
import com.applytrack.applications.domain.Deadline;
public record ApplicationInput(UUID requestId,String companyName,String postingTitle,String sourceUrl,String jobDescription,String qualifications,String memo,Deadline deadline) {
    public ApplicationInput {
        if(requestId==null) throw new IllegalArgumentException("requestId required");
        companyName=required(companyName,200);
        postingTitle=required(postingTitle,300);
        sourceUrl=optional(sourceUrl,4096);
        jobDescription=optional(jobDescription,20000);
        qualifications=optional(qualifications,20000);
        memo=optional(memo,10000);
        if(sourceUrl!=null){
            var u=URI.create(sourceUrl);
            if(u.getHost()==null||u.getUserInfo()!=null||!("https".equalsIgnoreCase(u.getScheme())||"http".equalsIgnoreCase(u.getScheme())))throw new IllegalArgumentException("Invalid source URL");
        }
        if(deadline==null)deadline=Deadline.unknown();
        if(deadline.closesAt()!=null)deadline=Deadline.atTime(deadline.closesAt().withOffsetSameInstant(java.time.ZoneOffset.UTC).withNano(deadline.closesAt().getNano()/1000*1000));
    }
    public String fingerprint(){
        try{
            var bytes=new java.io.ByteArrayOutputStream();
            var out=new java.io.DataOutputStream(bytes);
            for(String value:new String[]{
                companyName,postingTitle,sourceUrl,jobDescription,qualifications,memo,deadline.kind().name(),deadline.date()==null?null:deadline.date().toString(),deadline.closesAt()==null?null:deadline.closesAt().toString()}
                ){
                    if(value==null){
                        out.writeInt(-1);
                    }
                    else{
                        byte[] utf8=value.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                        out.writeInt(utf8.length);
                        out.write(utf8);
                    }
                }
                return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes.toByteArray()));
            }
            catch(java.io.IOException|java.security.NoSuchAlgorithmException error){
                throw new IllegalStateException("Unable to fingerprint registration",error);
            }
        }
        private static String required(String s,int max){
            s=optional(s,max);
            if(s==null)throw new IllegalArgumentException("Required field");
            return s;
        }
        private static String optional(String s,int max){
            if(s==null)return null;
            s=s.strip();
            if(s.length()>max)throw new IllegalArgumentException("Field too long");
            return s.isEmpty()?null:s;
        }
    }
