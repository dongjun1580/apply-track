package com.applytrack.applications.adapter.web;
import org.springframework.context.annotation.*;
import com.applytrack.applications.application.*;
@Configuration public class ApplicationConfiguration {
    @Bean ApplicationOperations applicationOperations(ApplicationStore store){
        return new ApplicationService(store);
    }
}
