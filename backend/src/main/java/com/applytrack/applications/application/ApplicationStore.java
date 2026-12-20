package com.applytrack.applications.application;
import java.util.*;
public interface ApplicationStore {
    ApplicationView save(UUID owner,ApplicationInput input);
    ApplicationView detail(UUID owner,UUID id);
    Results list(UUID owner,int page,int size,String status);
    record Results(List<ApplicationSummary> items,int page,int size,long totalElements,int totalPages){
    }
}
