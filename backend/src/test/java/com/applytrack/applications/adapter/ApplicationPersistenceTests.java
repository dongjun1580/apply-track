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
