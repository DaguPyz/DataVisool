/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.config;

import com.zsq.datavisoolservice.factory.WebParamEnumFactory;
import com.zsq.datavisoolservice.global.AppStatusCode;
import jakarta.annotation.Nonnull;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.format.FormatterRegistry;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.config.annotation.ContentNegotiationConfigurer;
import org.springframework.web.servlet.HandlerExceptionResolver;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurationSupport;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.List;

@Configuration
public class StaticSourceInterceptor extends WebMvcConfigurationSupport {

    @Override
    protected void configureContentNegotiation(ContentNegotiationConfigurer configurer) {
        configurer.mediaType("mjs", new MediaType("text", "javascript"));
    }

    @Override
    protected void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/index.html", "/favicon.ico")
                .addResourceLocations("classpath:/webapp/");
        registry.addResourceHandler("/assets/**")
                .addResourceLocations("classpath:/webapp/assets/");
        super.addResourceHandlers(registry);
    }

    @Override
    protected void addFormatters(FormatterRegistry registry) {
        registry.addConverterFactory(new WebParamEnumFactory());
    }

    @Bean
    public WebMvcConfigurer webMvcConfigurer() {
        return new WebMvcConfigurer() {
            @Override
            public void configureHandlerExceptionResolvers(@Nonnull List<HandlerExceptionResolver> resolvers) {
                resolvers.add((request, response, handler, ex) -> {
                    if (ex instanceof NoResourceFoundException) {
                        response.setStatus(AppStatusCode.NOT_FOUND.code());
                        return new ModelAndView();
                    }
                    return null;
                });
            }
        };
    }
}
