/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.config;

import com.baomidou.mybatisplus.autoconfigure.ConfigurationCustomizer;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.DynamicTableNameInnerInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor;
import com.zsq.datavisoolservice.core.migration.DatabaseCheck;
import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import org.apache.ibatis.mapping.DatabaseIdProvider;
import org.apache.ibatis.type.JdbcType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

import java.time.LocalDateTime;

@Configuration
public class MybatisPlusConfig {

    @Bean
    public ConfigurationCustomizer databaseDateTimeHandler() {
        return configuration -> {
            var handler = new DatabaseLocalDateTimeTypeHandler();
            configuration.getTypeHandlerRegistry().register(LocalDateTime.class, handler);
            configuration.getTypeHandlerRegistry().register(LocalDateTime.class, JdbcType.TIMESTAMP, handler);
        };
    }

    @Bean
    public SystemDatabase systemDatabase(Environment environment) {
        return SystemDatabase.forUrl(DatabaseCheck.datasourceProperty(environment, "url"));
    }

    @Bean
    public DatabaseIdProvider databaseIdProvider(SystemDatabase database) {
        return dataSource -> database.name();
    }

    @Bean
    public MybatisPlusInterceptor mybatisPlusInterceptor(SystemDatabase database) {
        MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
        if (database == SystemDatabase.POSTGRESQL) {
            // USER is a PostgreSQL keyword. Quote table references from both generated and handwritten SQL.
            interceptor.addInnerInterceptor(new DynamicTableNameInnerInterceptor(
                    (sql, table) -> "user".equals(table) ? "\"user\"" : table));
        }
        interceptor.addInnerInterceptor(new PaginationInnerInterceptor());
        return interceptor;
    }
}
