/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.schedule;

import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import jakarta.annotation.Resource;
import lombok.extern.log4j.Log4j2;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;


@Log4j2
@Component
public class DelDataScheduleTask {

    @Resource
    private com.zsq.datavisoolservice.service.impl.ai.ComponentDocumentService componentDocuments;

    @Resource
    private JdbcTemplate jdbcTemplate;

    @Resource
    private SystemDatabase systemDatabase;

    private static final String[] TABLES = new String[]{
            "project",
            "common_database",
            "common_api",
            "ai_model",
            "user",
            "image",
            "local_auth",
            "remote_component",
            "remote_component_document",
            "project_release"
    };

    private static final String DELETE_SQL = "delete from %s where deleted = 1";

    /**
     * 定时任务
     */
    @Scheduled(cron = "0 0 0 ? * SUN")
    @Transactional
    public void executeTask() {
        log.info("execute scheduled tasks: ==> delete expired data");
        // AssetReclaimer owns physical resources, even after business rows are purged.
        componentDocuments.cleanDeletedDocuments();
        deleteExpiredData();
    }

    private void deleteExpiredData() {
        for (String table : TABLES) {
            String tableName = systemDatabase == SystemDatabase.POSTGRESQL && "user".equals(table) ? "\"user\"" : table;
            jdbcTemplate.execute(String.format(DELETE_SQL, tableName));
        }
    }

}
