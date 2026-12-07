/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.service.impl;

import com.zsq.datavisoolservice.executor.DataBaseExecuteFactory;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;
import com.zsq.datavisoolservice.model.dto.DbExecutorDTO;
import com.zsq.datavisoolservice.model.po.CommonDatabasePO;
import com.zsq.datavisoolservice.service.CommonDatabaseService;
import com.zsq.datavisoolservice.service.DbExecutorService;
import com.zsq.datavisoolservice.util.Base64Util;
import jakarta.annotation.Resource;
import lombok.extern.log4j.Log4j2;
import org.springframework.jdbc.core.ColumnMapRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapperResultSetExtractor;
import org.springframework.jdbc.core.StatementCallback;
import org.springframework.stereotype.Service;

import java.sql.ResultSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Log4j2
@Service
public class DbExecutorServiceImpl implements DbExecutorService {

    @Resource
    private CommonDatabaseService commonDatabaseService;

    @Override
    public Object executeSql(DbExecutorDTO dbExecutorDTO) {
        if (dbExecutorDTO == null || dbExecutorDTO.getStatement() == null)
            throw new AppException(AppStatusCode.INVALID_PARAM, "未识别到有效sql，无法执行");
        String sql = Base64Util.decode(dbExecutorDTO.getStatement());
        if (sql.isBlank())
            throw new AppException(AppStatusCode.INVALID_PARAM, "未识别到有效sql，无法执行");
        CommonDatabasePO commonDatabasePO = commonDatabaseService.getDatabasePO(dbExecutorDTO.getId());
        if (commonDatabasePO == null)
            throw new AppException(AppStatusCode.DATA_EXCEPTION, "数据连接不存在");
        boolean select = sql.stripLeading().toLowerCase(Locale.ROOT).startsWith("select");
        if (!select && !Boolean.TRUE.equals(commonDatabasePO.getAllowSqlScript()))
            throw new AppException(AppStatusCode.INVALID_PARAM, "sql必须以select开头");
        JdbcTemplate jdbcTemplate = DataBaseExecuteFactory.buildJdbcTemplate(commonDatabasePO);
        try {
            return select ? jdbcTemplate.queryForList(sql) : executeScript(jdbcTemplate, sql);
        } catch (Exception e) {
            log.error("执行sql异常, sql:{}", sql, e);
            DataBaseExecuteFactory.removeCache(commonDatabasePO.getId());
            throw new AppException(AppStatusCode.SYSTEM_ERR, "sql执行失败，请联系管理员");
        }
    }

    private List<Map<String, Object>> executeScript(JdbcTemplate jdbcTemplate, String sql) {
        return jdbcTemplate.execute((StatementCallback<List<Map<String, Object>>>) statement -> {
            boolean hasRows = statement.execute(sql);
            while (!hasRows && statement.getUpdateCount() != -1)
                hasRows = statement.getMoreResults();
            if (!hasRows)
                return List.of();
            try (ResultSet rows = statement.getResultSet()) {
                return new RowMapperResultSetExtractor<>(new ColumnMapRowMapper()).extractData(rows);
            }
        });
    }
}
