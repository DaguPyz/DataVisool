/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.core.migration;


import org.springframework.core.env.Environment;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.logging.Logger;

public class DatabaseCheck {

    private static final Logger log = Logger.getLogger(DatabaseCheck.class.getName());

    /** Read the same resolved configuration as the datasource, before its beans are created. */
    public static void dbCheck(Environment environment) {
        String url = datasourceProperty(environment, "url");
        String username = datasourceProperty(environment, "username");
        String password = datasourceProperty(environment, "password");
        initialize(url, username, password);
    }

    public static String datasourceProperty(Environment environment, String name) {
        String value = environment.getProperty("spring.datasource.druid." + name);
        return value != null ? value : environment.getRequiredProperty("spring.datasource." + name);
    }

    public static void initialize(String url, String username, String password) {
        if (url.isBlank() || username.isBlank()) {
            throw new IllegalStateException("数据库 URL 和用户名不能为空，请检查 config/application.yml。");
        }
        try (Connection conn = DriverManager.getConnection(url, username, password)) {
            log.info("数据库预连接成功");
        } catch (SQLException e) {
            // Keep the legacy MySQL auto-create path for deployments that provision a new catalog.
            int slash = url.indexOf('/', url.indexOf("://") + 3);
            String dbName = extractDbName(url);
            if (!url.startsWith("jdbc:mysql://") || e.getErrorCode() != 1049
                    || dbName == null || !dbName.matches("[A-Za-z0-9_$-]{1,64}")) {
                throw new IllegalStateException("数据库连接失败，请检查连接配置及数据库状态。", e);
            }
            String systemUrl = url.substring(0, slash + 1) + "mysql" + url.substring(slash + 1 + dbName.length());
            try (Connection conn = DriverManager.getConnection(systemUrl, username, password);
                 Statement statement = conn.createStatement()) {
                statement.executeUpdate("create database if not exists `" + dbName
                        + "` default character set utf8mb4 collate utf8mb4_general_ci");
                log.info("数据库创建成功");
            } catch (SQLException exception) {
                throw new IllegalStateException("无法创建 MySQL 数据库，请检查账号权限或手动创建数据库。", exception);
            }
        }
    }

    private static String extractDbName(String url) {
        try {
            String withoutPrefix = url.substring(url.indexOf("://") + 3);
            String[] parts = withoutPrefix.split("/", 2);
            if (parts.length < 2)
                return null;
            String dbAndParams = parts[1];
            int idx = dbAndParams.indexOf("?");
            return (idx == -1) ? dbAndParams : dbAndParams.substring(0, idx);
        } catch (Exception e) {
            return null;
        }
    }


}
