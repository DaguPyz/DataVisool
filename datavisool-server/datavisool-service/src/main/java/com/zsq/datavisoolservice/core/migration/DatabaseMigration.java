/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.core.migration;


import de.vandermeer.asciitable.AT_Context;
import de.vandermeer.asciitable.AsciiTable;
import com.zsq.datavisoolservice.security.BCryptUtil;
import lombok.extern.log4j.Log4j2;
import org.apache.ibatis.jdbc.ScriptRunner;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.core.BeanPropertyRowMapper;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.util.CollectionUtils;

import java.io.IOException;
import java.io.FileNotFoundException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.Reader;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.*;
import java.util.stream.Collectors;

@Log4j2
@Component
public class DatabaseMigration {

    /**
     * 脚本执行日志记录表
     */
    private static final String MIGRATION_TABLE_NAME = "migration_history";

    /**
     * 基线版本
     */
    private static final String BASELINE = "baseline";
    private static final String ADMIN_PASSWORD_MARKER = "!DATAVISOOL_INITIAL_ADMIN_PASSWORD_REQUIRED!";

    private TreeSet<Migration> allMigrations;

    /**
     * 创建migration表
     */
    private static final String TABLE_CREATE_SQL = """
            CREATE TABLE IF NOT EXISTS migration_history (
              id varchar(32) NOT NULL PRIMARY KEY,
              version varchar(128) NOT NULL,
              file_name varchar(255) NOT NULL,
              execute_user varchar(128) NOT NULL,
              execute_date timestamp NOT NULL,
              success smallint NOT NULL
            )
            """;

    @Value("${spring.datasource.druid.url}")
    private String url;

    @Value("${spring.datasource.druid.username}")
    private String username;

    @Value("#{environment.getProperty('spring.datasource.druid.password')}")
    private String password;

    @Value("${DATAVISOOL_ADMIN_PASSWORD:${datavisool.initial-admin-password:}}")
    private String initialAdminPassword;

    @Autowired(required = false)
    private SetupAdminCredential setupAdmin;

    private final JdbcTemplate jdbcTemplate;

    public DatabaseMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * 数据库脚本执行入口
     */
    public void migration() throws Exception {
        if (getAllMigrations().isEmpty()) {
            throw new IllegalStateException("缺少当前应用数据库类型的初始化脚本。");
        }
        //自动脚本执行前准备工作，创建migration表
        prepareMigrationTable();
        //获取需要执行的脚本
        Set<Migration> migrations = getMigrations();
        if (CollectionUtils.isEmpty(migrations)) {
            printCurrentVersion();
            log.info("无需执行脚本，当前数据库版本为 " + getAllMigrations().last().getVersion());
            return;
        }
        //执行脚本
        RuntimeException exception = doMigrations((TreeSet<Migration>) migrations);
        //打印当前数据库版本
        printCurrentVersion();
        if (exception != null)
            throw exception;
    }

    /**
     * 获取需要执行的脚本
     */
    private Set<Migration> getMigrations() throws IOException {
        //获取所有符合格式的脚本
        TreeSet<Migration> migrations = getAllMigrations();
        if (migrations.isEmpty()) {
            log.warn("未找到任何脚本文件!");
            return Collections.emptySet();
        }
        //查询脚本执行历史记录
        TreeSet<Migration> migrationHistories = new TreeSet<>(jdbcTemplate.query("select * from migration_history", new BeanPropertyRowMapper<>(Migration.class)));
        //过滤出本次需要执行的脚本
        Set<Migration> migrationsToDo;
        if (CollectionUtils.isEmpty(migrationHistories)) {
            return new TreeSet<>(migrations);
        } else {
            Migration lastMigration = migrationHistories.last();
            migrationsToDo = migrations.tailSet(lastMigration, !lastMigration.isSuccess());
        }
        return migrationsToDo;
    }

    private RuntimeException doMigrations(TreeSet<Migration> migrations) throws SQLException {
        //获取待执行脚本列表中最早的脚本
        Migration first = migrations.first();
        if (BASELINE.equalsIgnoreCase(first.getVersion())) {
            log.info("数据库没有版本管理，执行基线脚本...");
            if (!doBaseLine(first))
                return new RuntimeException("基线脚本执行失败!");
            migrations.remove(first);
        }
        for (Migration migration : migrations) {
            log.info("执行脚本--> 版本: " + migration.getVersion());
            migration.setExecuteUser(username);
            migration.setExecuteDate(new Date());
            //执行脚本
            migration.setSuccess(doMigration(migration));
            //记录脚本执行结果
            upsertMigration(migration);
            if (!migration.isSuccess()) {
                return new RuntimeException("执行终端，版本为:  " + migration.getVersion());
            } else {
                log.info("脚本执行成功，版本: " + migration.getVersion());
            }
        }
        log.info("所有脚本执行完毕...");
        return null;
    }

    private boolean doMigration(Migration migration) {
        try {
            Resource upgradeFile = migration.getUpgradeFile();
            boolean success = runScript(upgradeFile, true);
            if (success)
                return true;
            log.error("执行脚本失败! 版本: " + migration.getVersion() + ". 即将执行回滚脚本...");
            Resource rollbackFile = migration.getRollbackFile();
            if (rollbackFile != null) {
                runScript(rollbackFile, false);
                log.info("回滚脚本 (" + rollbackFile.getFilename() + ") 已成功执行!");
            } else {
                log.warn("回滚脚本不存在。跳过执行");
            }
            return false;
        } catch (Exception e) {
            log.error("自动脚本失败！版本: " + migration.getVersion(), e);
            return false;
        }
    }

    private boolean doBaseLine(Migration baseline) throws SQLException {
        Set<String> tables = tableNames();
        tables.remove(MIGRATION_TABLE_NAME);
        if (!CollectionUtils.isEmpty(tables)) {
            log.info("在非空数据库上执行基线脚本...");
            baseline.setSuccess(true);
        } else {
            log.info("在空数据库上执行基线脚本...");
            String adminHash = setupAdmin == null ? initialAdminPasswordHash(initialAdminPassword) : setupAdmin.hash;
            baseline.setSuccess(runScript(baseline.getUpgradeFile(), true, adminHash));
        }
        baseline.setExecuteUser(username);
        baseline.setExecuteDate(new Date());
        upsertMigration(baseline);
        return baseline.isSuccess();
    }

    /**
     * sql脚本执行前准备工作，创建migration表
     */
    private void prepareMigrationTable() {
        if (!tableNames().contains(MIGRATION_TABLE_NAME)) {
            String options = SystemDatabase.forUrl(url) == SystemDatabase.MYSQL ? " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4" : "";
            jdbcTemplate.execute(TABLE_CREATE_SQL + options);
        }
    }

    private Set<String> tableNames() {
        return jdbcTemplate.execute((ConnectionCallback<Set<String>>) SystemDatabase::tableNames);
    }

    /**
     * 从指定的目录加载所有的符合格式的脚本文件
     */
    public static boolean hasMigrationScripts(SystemDatabase database) throws IOException {
        return Arrays.stream(migrationFiles(database))
                .anyMatch(resource -> resource.getFilename().startsWith(ScriptType.UPGRADE.getPrefix())
                        && resource.getFilename().endsWith("__" + BASELINE + ".sql"));
    }

    private static Resource[] migrationFiles(SystemDatabase database) throws IOException {
        try {
            return Arrays.stream(new PathMatchingResourcePatternResolver().getResources(database.migrationPattern()))
                    .filter(Migration::isMigrationFile).toArray(Resource[]::new);
        } catch (FileNotFoundException missingDirectory) {
            return new Resource[0];
        }
    }

    private TreeSet<Migration> getAllMigrations() throws IOException {
        if (allMigrations != null) return allMigrations;
        TreeSet<Migration> migrations = new TreeSet<>();
        Map<String, List<Resource>> resourceMap = Arrays.stream(migrationFiles(SystemDatabase.forUrl(url)))
                .collect(Collectors.groupingBy(resource -> resource.getFilename().substring(1)));
        for (List<Resource> resourceList : resourceMap.values()) {
            Resource upgrade = null;
            Resource rollback = null;
            for (Resource resource : resourceList) {
                if (resource.getFilename().startsWith(ScriptType.UPGRADE.getPrefix())) {
                    upgrade = resource;
                } else {
                    rollback = resource;
                }
            }
            if (upgrade != null && !migrations.add(new Migration(upgrade, rollback))) {
                throw new IllegalStateException("Duplicate migration version in " + upgrade.getFilename());
            }
        }
        allMigrations = migrations;
        return migrations;
    }

    private void upsertMigration(Migration migration) {
        int success = migration.isSuccess() ? 1 : 0;
        Timestamp executedAt = new Timestamp(migration.getExecuteDate().getTime());
        List<Boolean> histories = jdbcTemplate.query("select success from migration_history where id = ?",
                (result, row) -> result.getBoolean(1), migration.getId());
        if (!histories.isEmpty() && !histories.get(0)) {
            jdbcTemplate.update("update migration_history set success = ?, execute_date = ? where id = ?",
                    success, executedAt, migration.getId());
            return;
        }
        jdbcTemplate.update("""
                insert into migration_history (id, version, file_name, execute_user, execute_date, success)
                values (?, ?, ?, ?, ?, ?)
                """, migration.getId(), migration.getVersion(), migration.getFileName(), migration.getExecuteUser(),
                executedAt, success);
    }

    private boolean runScript(Resource resource, boolean stopOnError) {
        return runScript(resource, stopOnError, null);
    }

    public static boolean isValidInitialAdminPassword(String value) {
        return value != null && !value.isBlank() && value.codePointCount(0, value.length()) >= 8
                && value.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    public static final class SetupAdminCredential {
        private final String hash;

        public SetupAdminCredential(String password) {
            this.hash = initialAdminPasswordHash(password);
        }
    }

    static String initialAdminPasswordHash(String value) {
        if (!isValidInitialAdminPassword(value)) {
            throw new IllegalStateException("首次初始化数据库需要设置管理员密码：DATAVISOOL_ADMIN_PASSWORD 或 datavisool.initial-admin-password，至少 8 个字符且不超过 72 字节。");
        }
        return BCryptUtil.hashPassword(value);
    }

    private boolean runScript(Resource resource, boolean stopOnError, String initialAdminHash) {
        try (Connection connection = DriverManager.getConnection(url, username, password)) {
            ScriptRunner scriptRunner = new ScriptRunner(connection);
            scriptRunner.setAutoCommit(false);
            scriptRunner.setStopOnError(stopOnError);
            scriptRunner.setSendFullScript(false);
            LogWriter logWriter = new LogWriter(System.out);
            if (!stopOnError) {
                scriptRunner.setErrorLogWriter(logWriter);
            }
            scriptRunner.setLogWriter(initialAdminHash == null ? logWriter : null);
            if (initialAdminHash != null) {
                scriptRunner.setErrorLogWriter(null);
            }
            try (Reader reader = initialAdminHash == null
                    ? new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8)
                    : baselineReader(resource, initialAdminHash)) {
                scriptRunner.runScript(reader);
            }
            return true;
        } catch (Exception e) {
            log.error("Script execute failed! " + resource.getFilename());
            return false;
        }
    }

    static Reader baselineReader(Resource resource, String initialAdminHash) throws IOException {
        String sql = resource.getContentAsString(StandardCharsets.UTF_8);
        int marker = sql.indexOf(ADMIN_PASSWORD_MARKER);
        if (marker < 0 || marker != sql.lastIndexOf(ADMIN_PASSWORD_MARKER)) {
            throw new IOException("基线脚本的管理员密码占位符无效");
        }
        return new StringReader(sql.replace(ADMIN_PASSWORD_MARKER, initialAdminHash));
    }

    private void printCurrentVersion() {
        String currentVersion = null, lastVersion = null;
        TreeSet<Migration> migrations = queryMigrationHistory();
        if (!CollectionUtils.isEmpty(migrations)) {
            Migration last = migrations.last();
            while (last != null && !last.isSuccess()) {
                last = migrations.lower(last);
            }
            if (last != null) {
                currentVersion = last.getVersion();
            }
        }

        try {
            TreeSet<Migration> allMigrations = getAllMigrations();
            lastVersion = allMigrations.last().getVersion();
        } catch (Exception e) {
            log.error("获取最新版本失败! ", e);
        }
        AT_Context at_context = new AT_Context();
        AsciiTable asciiTable = new AsciiTable(at_context);
        asciiTable.addRule();
        asciiTable.addRow("Last Script Version ", lastVersion);
        asciiTable.addRule();
        asciiTable.addRow("Current Database Version ", currentVersion);
        asciiTable.addRule();
        if (Objects.equals(lastVersion, currentVersion)) {
            log.info("\n" + asciiTable.render());
        } else {
            log.error(asciiTable.render());
        }
    }

    private TreeSet<Migration> queryMigrationHistory() {
        return new TreeSet<>(jdbcTemplate.query("select * from migration_history", new BeanPropertyRowMapper<>(Migration.class)));
    }

    static class LogWriter extends PrintWriter {

        public LogWriter(OutputStream out) {
            super(out);
        }

        @Override
        public void write(String s) {
            log.info(s);
        }
    }

}
