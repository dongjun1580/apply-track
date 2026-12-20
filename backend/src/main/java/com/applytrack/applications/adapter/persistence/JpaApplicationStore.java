package com.applytrack.applications.adapter.persistence;
import java.util.*;
import com.applytrack.applications.application.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.*;
@Component public class JpaApplicationStore implements ApplicationStore {
    private final ApplicationRepository repository;
    private final TransactionTemplate insert;
    public JpaApplicationStore(ApplicationRepository repository,PlatformTransactionManager manager){
        this.repository=repository;
        insert=new TransactionTemplate(manager);
        insert.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }
    public ApplicationView save(UUID owner,ApplicationInput input){
        var existing=repository.findByOwnerIdAndRequestId(owner,input.requestId());
        if(existing.isPresent())return replay(existing.get(),input);
        try{
            return insert.execute(tx->view(repository.saveAndFlush(new ApplicationEntity(owner,input))));
        }
        catch(DataIntegrityViolationException error){
            var winner=repository.findByOwnerIdAndRequestId(owner,input.requestId());
            if(winner.isEmpty())throw error;
            return replay(winner.get(),input);
        }
    }
    private ApplicationView replay(ApplicationEntity entity,ApplicationInput input){
        if(!input.fingerprint().equals(entity.registrationFingerprint))throw new ApplicationFailure.Conflict();
        return view(entity);
    }
    public ApplicationView detail(UUID owner,UUID id){
        return view(repository.findByIdAndOwnerIdAndTrashedAtIsNull(id,owner).orElseThrow(ApplicationFailure.Missing::new));
    }
    public Results list(UUID owner,int page,int size,String status){
        if(page<0||size<1||size>100||status!=null&&!Set.of("PREPARING","SUBMITTED").contains(status))throw new IllegalArgumentException("Invalid page or status");
        var paging=PageRequest.of(page,size,Sort.by(Sort.Order.desc("createdAt"),Sort.Order.asc("id")));
        var result=status==null?repository.findByOwnerIdAndTrashedAtIsNull(owner,paging):repository.findByOwnerIdAndTrashedAtIsNullAndSubmissionStatus(owner,status,paging);
        return new Results(result.stream().map(JpaApplicationStore::summary).toList(),page,size,result.getTotalElements(),result.getTotalPages());
    }
    private static ApplicationView view(ApplicationEntity e){
        return new ApplicationView(e.id,e.companyName,e.postingTitle,e.sourceUrl,e.jobDescription,e.qualifications,e.memo,e.input().deadline(),e.submissionStatus,e.revision,e.createdAt,e.updatedAt);
    }
    private static ApplicationSummary summary(ApplicationEntity e){
        return new ApplicationSummary(e.id,e.companyName,e.postingTitle,deadline(e),e.submissionStatus,e.revision,e.createdAt,e.updatedAt);
    }
    private static com.applytrack.applications.domain.Deadline deadline(ApplicationEntity e){
        return new com.applytrack.applications.domain.Deadline(com.applytrack.applications.domain.Deadline.Kind.valueOf(e.deadlineKind),e.deadlineDate,e.deadlineClosesAt);
    }
}
