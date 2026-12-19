package com.applytrack.jobextraction.adapter;
import com.applytrack.jobextraction.application.*;
import com.applytrack.jobextraction.domain.SaraminPostingUrl;
import com.applytrack.applications.domain.Deadline;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import java.net.*;
import java.net.http.*;
import java.time.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import static com.applytrack.jobextraction.application.ExtractionFailure.Code.*;
public final class SaraminClient implements PostingLookup, AutoCloseable {
    private final String key;
    private final URI endpoint;
    private final HttpClient client;
    public SaraminClient(String key) {
        this(key, URI.create("https://oapi.saramin.co.kr/job-search"));
    }
    SaraminClient(String key, URI endpoint) {
        this.key=key;
        this.endpoint=endpoint;
        this.client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
    }
    @Override
    public void close() { client.close(); }

    public ExtractionCandidate lookup(SaraminPostingUrl posting) {
        if(key==null || key.isBlank()) throw new ExtractionFailure(PROVIDER_NOT_CONFIGURED);
        var uri=URI.create(endpoint.toString()+"?access-key="+URLEncoder.encode(key,StandardCharsets.UTF_8)+"&id="+posting.postingId());
        try {
            var request=HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(8)).header("Accept","application/json").GET().build();
            var response=client.send(request,boundedBody());
            if(response.statusCode()==429) throw new ExtractionFailure(PROVIDER_RATE_LIMITED);
            if(response.statusCode()!=200) throw new ExtractionFailure(PROVIDER_UNAVAILABLE);
            if(response.body().length>1048576) throw new ExtractionFailure(INVALID_PROVIDER_RESPONSE);
            return decode(response.body(),posting);
        }
        catch(ExtractionFailure e) {
            throw e;
        }
        catch(InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ExtractionFailure(PROVIDER_UNAVAILABLE);
        }
        catch(Exception e) {
            throw new ExtractionFailure(PROVIDER_UNAVAILABLE);
        }
    }
    private static HttpResponse.BodyHandler<byte[]> boundedBody() {
        return info -> new HttpResponse.BodySubscriber<>() {
            private final HttpResponse.BodySubscriber<byte[]> delegate=HttpResponse.BodySubscribers.ofByteArray();
            private java.util.concurrent.Flow.Subscription subscription;
            private int count;
            public java.util.concurrent.CompletionStage<byte[]> getBody() {
                return delegate.getBody();
            }
            public void onSubscribe(java.util.concurrent.Flow.Subscription value) {
                subscription=value;
                delegate.onSubscribe(value);
            }
            public void onNext(java.util.List<java.nio.ByteBuffer> buffers) {
                long incoming=buffers.stream().mapToLong(java.nio.ByteBuffer::remaining).sum();
                if(incoming>1048576-count) {
                    subscription.cancel();
                    delegate.onError(new java.io.IOException("Response too large"));
                }
                else {
                    count+=(int)incoming;
                    delegate.onNext(buffers);
                }
            }
            public void onError(Throwable error) {
                delegate.onError(error);
            }
            public void onComplete() {
                delegate.onComplete();
            }
        }
        ;
    }
    public static ExtractionCandidate decode(byte[] bytes,SaraminPostingUrl posting) {
        try {
            JsonNode root=JsonMapper.builder().build().readTree(bytes);
            if(root.has("code")) {
                String code=root.path("code").asText();
                throw new ExtractionFailure(code.equals("4")?PROVIDER_RATE_LIMITED:PROVIDER_UNAVAILABLE);
            }
            var jobs=root.path("jobs").path("job");
            if(!jobs.isArray()) throw new ExtractionFailure(INVALID_PROVIDER_RESPONSE);
            if(jobs.isEmpty()) throw new ExtractionFailure(POSTING_NOT_FOUND);
            if(jobs.size()!=1 || !posting.postingId().equals(jobs.get(0).path("id").asText())) throw new ExtractionFailure(INVALID_PROVIDER_RESPONSE);
            var job=jobs.get(0);
            String company=text(job.path("company").path("detail").path("name"));
            String title=text(job.path("position").path("title"));
            String type=job.path("close-type").path("code").asText();
            Deadline deadline=Deadline.unknown();
            if(type.equals("3")) deadline=Deadline.open();
            if(type.equals("1")) {
                String timestamp=text(job.path("expiration-timestamp"));
                if(timestamp!=null) deadline=Deadline.atTime(OffsetDateTime.ofInstant(Instant.ofEpochSecond(Long.parseLong(timestamp)),ZoneOffset.ofHours(9)));
            }
            var missing=new ArrayList<String>(List.of("jobDescription","qualifications"));
            if(company==null) missing.add("companyName");
            if(title==null) missing.add("postingTitle");
            if(deadline.kind()==Deadline.Kind.UNKNOWN) missing.add("deadline");
            String active=job.path("active").asText();
            return new ExtractionCandidate(posting.canonicalUrl(),company,title,null,null,deadline,active.equals("1")?Boolean.TRUE:active.equals("0")?Boolean.FALSE:null,text(job.path("close-type").path("name")),List.copyOf(missing),List.of("\uC0C1\uC138 \uC5C5\uBB34\uC640 \uC790\uACA9 \uC694\uAC74\uC744 \uC9C1\uC811 \uD655\uC778\uD574 \uC8FC\uC138\uC694."),true);
        }
        catch(ExtractionFailure e) {
            throw e;
        }
        catch(Exception e) {
            throw new ExtractionFailure(INVALID_PROVIDER_RESPONSE);
        }
    }
    private static String text(JsonNode node) {
        return node.isMissingNode()||node.isNull()||node.asText().isBlank()?null:node.asText().strip();
    }
}
