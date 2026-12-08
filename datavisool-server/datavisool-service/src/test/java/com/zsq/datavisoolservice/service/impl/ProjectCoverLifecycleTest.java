/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.MybatisSqlSessionFactoryBuilder;
import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.mapper.ProjectMapper;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProjectCoverLifecycleTest {
    @TempDir Path resourceRoot;

    @Test
    void expiredProjectCoverCleanupPreservesFilesUntilTheLastCopyIsDeleted() throws Exception {
        var source = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        var jdbc = new JdbcTemplate(source);
        jdbc.execute("create table project(id bigint primary key, cover varchar(255), deleted int not null)");
        jdbc.update("insert into project values (1, 'shared.png', 1), (2, 'shared.png', 0), (3, 'discard.png', 1), (4, 'active.png', 0)");

        var config = new MybatisConfiguration();
        config.setEnvironment(new Environment("test", new JdbcTransactionFactory(), source));
        config.addMapper(ProjectMapper.class);
        var factory = new MybatisSqlSessionFactoryBuilder().build(config);

        String previousRoot = AppBaseConfig.ROOT_PATH;
        String previousCoverPath = AppBaseConfig.COVER_PATH;
        AppBaseConfig.ROOT_PATH = resourceRoot.toString();
        AppBaseConfig.COVER_PATH = "covers";
        try (var session = factory.openSession(true)) {
            var service = new ProjectServiceImpl(session.getMapper(ProjectMapper.class), null, null, null, null, null);
            Path coverDir = Files.createDirectories(Path.of(AppBaseConfig.getCoverPath()));
            Path shared = Files.writeString(coverDir.resolve("shared.png"), "shared cover");
            Path discarded = Files.writeString(coverDir.resolve("discard.png"), "discarded cover");
            Path active = Files.writeString(coverDir.resolve("active.png"), "active cover");

            service.cleanExpiredCovers();
            assertTrue(Files.exists(shared));
            assertTrue(Files.exists(active));
            assertFalse(Files.exists(discarded));

            jdbc.update("update project set deleted = 1 where id = 2");
            session.clearCache();
            service.cleanExpiredCovers();
            assertFalse(Files.exists(shared));
            assertTrue(Files.exists(active));
        } finally {
            AppBaseConfig.ROOT_PATH = previousRoot;
            AppBaseConfig.COVER_PATH = previousCoverPath;
        }
    }
}
