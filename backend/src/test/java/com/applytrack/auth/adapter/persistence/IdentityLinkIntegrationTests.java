package com.applytrack.auth.adapter.persistence;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.assertThat;
@SpringBootTest
class IdentityLinkIntegrationTests {
    @Autowired JdbcIdentityStore identities;
    @Autowired JdbcTemplate jdbc;
    @Test void concurrentFirstLoginReusesOneOwnerWithoutOrphans() throws Exception {
        String subject = "synthetic-" + UUID.randomUUID();
        int priorOrphans = jdbc.queryForObject("select count(*) from app_user u where not exists (select 1 from external_identity e where e.user_id=u.id)",Integer.class);
        try (var executor = Executors.newFixedThreadPool(4)) {
            var gate = new CountDownLatch(1);
            var futures = new ArrayList<Future<UUID>>();
            for (int index=0;index<4;index++) futures.add(executor.submit(() -> { gate.await(); return identities.findOrCreate("google",subject); }));
            gate.countDown();
            var owners = new HashSet<UUID>();
            for (var result:futures) owners.add(result.get(15,TimeUnit.SECONDS));
            assertThat(owners).hasSize(1);
            assertThat(identities.findOrCreate("google",subject)).isEqualTo(owners.iterator().next());
            assertThat(jdbc.queryForObject("select count(*) from external_identity where provider='google' and subject=?",Integer.class,subject)).isEqualTo(1);
            assertThat(jdbc.queryForObject("select count(*) from app_user u where not exists (select 1 from external_identity e where e.user_id=u.id)",Integer.class)).isEqualTo(priorOrphans);
            jdbc.update("delete from external_identity where provider='google' and subject=?",subject);
            jdbc.update("delete from app_user where id=?",owners.iterator().next());
        }
    }
}
