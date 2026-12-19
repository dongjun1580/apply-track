package com.applytrack.applications.application;
import java.util.UUID;
public final class ApplicationService implements ApplicationOperations {
    private final ApplicationStore store;
    public ApplicationService(ApplicationStore store){
        this.store=store;
    }
    public ApplicationView save(UUID owner,ApplicationInput input){
        return store.save(owner,input);
    }
    public ApplicationView detail(UUID owner,UUID id){
        return store.detail(owner,id);
    }
    public ApplicationStore.Results list(UUID owner,int page,int size,String status){
        if(page<0||size<1||size>100||status!=null&&!java.util.Set.of("PREPARING","SUBMITTED").contains(status))throw new IllegalArgumentException("Invalid page or status");
        return store.list(owner,page,size,status);
    }
}
