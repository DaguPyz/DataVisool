/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.config;

import com.baomidou.mybatisplus.annotation.DbType;
import com.baomidou.mybatisplus.autoconfigure.ConfigurationCustomizer;
import com.baomidou.mybatisplus.core.toolkit.PluginUtils;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.DynamicTableNameInnerInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.InnerInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor;
import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import com.zsq.datavisoolservice.core.migration.DatabaseCheck;
import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import org.apache.ibatis.executor.Executor;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.DatabaseIdProvider;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.session.ResultHandler;
import org.apache.ibatis.session.RowBounds;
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
    public DatabaseDialect databaseDialect(SystemDatabase database) {
        return database.dialect();
    }

    @Bean
    public DatabaseIdProvider databaseIdProvider(SystemDatabase database) {
        return dataSource -> database.name();
    }

    @Bean
    public MybatisPlusInterceptor mybatisPlusInterceptor(SystemDatabase database) {
        MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
        if (database != SystemDatabase.MYSQL) {
            interceptor.addInnerInterceptor(new DynamicTableNameInnerInterceptor(
                    (sql, table) -> "user".equals(table) ? database.dialect().userTable() : table));
        }
        if (database == SystemDatabase.SQLSERVER) {
            // Wrapper.last clauses are part of the SQL before MyBatis-Plus adds page boundaries.
            interceptor.addInnerInterceptor(new InnerInterceptor() {
                @Override
                public void beforeQuery(Executor executor, MappedStatement statement, Object parameter,
                                        RowBounds bounds, ResultHandler handler, BoundSql sql) {
                    PluginUtils.mpBoundSql(sql).sql(database.dialect().select(sql.getSql()));
                }
            });
            interceptor.addInnerInterceptor(new PaginationInnerInterceptor(DbType.SQL_SERVER));
        } else {
            interceptor.addInnerInterceptor(new PaginationInnerInterceptor());
        }
        return interceptor;
    }
}
