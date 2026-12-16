package com.zsq.datavisoolservice.service.impl.ai;

import com.zsq.model.ModelClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class ModelClientConfiguration {
    @Bean ModelClient modelClient() { return new ModelClient(); }
}
