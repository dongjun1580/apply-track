package com.applytrack.applications.adapter;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import com.applytrack.applications.application.*;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
@SpringBootTest class ApplicationPersistenceTests {
    @Autowired ApplicationStore store;
    @Autowired JdbcTemplate jdbc;
    private final java.util.List<UUID> createdOwners = new java.util.ArrayList<>();
    @org.junit.jupiter.api.AfterEach void cleanup(){for(UUID owner:createdOwners){jdbc.update("delete from job_application where owner_id=?",owner);jdbc.update("delete from app_user where id=?",owner);}}
    UUID owner(){
        UUID id=UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)",id);
        createdOwners.add(id);
        return id;
    }
    ApplicationInput input(UUID request,String title){
        return new ApplicationInput(request,"Example",title,"https://example.com/job",null,null,null,null);
    }
    @Test void replayConflictAndOwnership(){
        var owner=owner();
        var request=UUID.randomUUID();
        var first=store.save(owner,input(request,"Title"));
        jdbc.update("update job_application set memo=? where id=?","Later edit",first.id());
        assertThat(store.save(owner,input(request,"Title")).id()).isEqualTo(first.id());
        assertThatThrownBy(()->store.save(owner,input(request,"Changed"))).isInstanceOf(ApplicationFailure.Conflict.class);
        assertThatThrownBy(()->store.detail(owner(),first.id())).isInstanceOf(ApplicationFailure.Missing.class);
        assertThat(store.list(owner,0,20,null).totalElements()).isEqualTo(1);
        assertThat(store.save(owner,input(UUID.randomUUID(),"Title")).id()).isNotEqualTo(first.id());
    }
    static String korean(int index,String label,int length){
        var prefix=label+index+" ";
        return prefix+"지원공고본문".repeat(length).substring(0,length-prefix.length());
    }
    @Test void listReturnsBoundedSummariesWhileDetailKeepsFullText()throws Exception{
        var owner=owner();
        var saved=new LinkedHashMap<UUID,ApplicationInput>();
        for(int i=0;i<20;i++){
            var input=new ApplicationInput(UUID.randomUUID(),korean(i,"회사",200),korean(i,"공고",300),
                "https://example.com/jobs?q="+"a".repeat(4000)+i,korean(i,"직무",19990),korean(i,"자격",19990),korean(i,"메모",9990),
                com.applytrack.applications.domain.Deadline.onDate(java.time.LocalDate.of(2027,1,1).plusDays(i)));
            saved.put(store.save(owner,input).id(),input);
        }
        var results=store.list(owner,0,20,null);
        assertThat(results.totalElements()).isEqualTo(20);
        assertThat(results.items()).extracting(ApplicationSummary::id).containsExactlyInAnyOrderElementsOf(saved.keySet());
        for(var summary:results.items()){
            var input=saved.get(summary.id());
            assertThat(summary.companyName()).isEqualTo(input.companyName());
            assertThat(summary.postingTitle()).isEqualTo(input.postingTitle());
            assertThat(summary.deadline()).isEqualTo(input.deadline());
            assertThat(summary.submissionStatus()).isEqualTo("PREPARING");
        }
        var mapper=tools.jackson.databind.json.JsonMapper.builder().build();
        byte[] json=mapper.writeValueAsBytes(results);
        assertThat(json.length).isLessThan(256*1024);
        var items=mapper.readTree(json).path("items");
        assertThat(items.size()).isEqualTo(20);
        for(var item:items){
            assertThat(item.properties().stream().map(Map.Entry::getKey).toList()).containsExactlyInAnyOrder("id","companyName","postingTitle","deadline","submissionStatus","submittedOn","revision","createdAt","updatedAt");
        }
        for(var entry:saved.entrySet()){
            var detail=store.detail(owner,entry.getKey());
            var input=entry.getValue();
            assertThat(detail.sourceUrl()).isEqualTo(input.sourceUrl());
            assertThat(detail.jobDescription()).isEqualTo(input.jobDescription()).hasSize(19990);
            assertThat(detail.qualifications()).isEqualTo(input.qualifications()).hasSize(19990);
            assertThat(detail.memo()).isEqualTo(input.memo()).hasSize(9990);
        }
    }
    @Test void concurrentRetriesCreateOneApplication()throws Exception{
        UUID owner=owner(),request=UUID.randomUUID();
        try(var executor=Executors.newFixedThreadPool(4)){
            var tasks=new ArrayList<Callable<UUID>>();
            var barrier=new CyclicBarrier(4);
            for(int i=0;i<4;i++)tasks.add(()->{barrier.await(10,TimeUnit.SECONDS);return store.save(owner,input(request,"Concurrent")).id();});
            var ids=new HashSet<UUID>();
            for(var future:executor.invokeAll(tasks))ids.add(future.get());
            assertThat(ids).hasSize(1);
            assertThat(store.list(owner,0,20,null).totalElements()).isEqualTo(1);
        }
    }
}
