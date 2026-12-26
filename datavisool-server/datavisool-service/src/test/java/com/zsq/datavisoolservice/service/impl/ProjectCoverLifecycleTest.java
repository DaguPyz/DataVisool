/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.impl;

import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import com.zsq.datavisoolservice.asset.AssetFixture;
import com.zsq.datavisoolservice.asset.AssetReclaimer;
import com.zsq.datavisoolservice.asset.AssetSource;
import com.zsq.datavisoolservice.config.AppBaseConfig;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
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
        jdbc.execute("create table project(id bigint primary key, cover varchar(255), deleted int not null, user_id bigint default 7, data_json clob)");
        jdbc.update("insert into project(id,cover,deleted) values (1, 'shared.png', 1), (2, 'shared.png', 0), (3, 'discard.png', 1), (4, 'active.png', 0)");

        var assets = new AssetFixture(jdbc);
        var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        var cleanup = new AssetReclaimer(jdbc, tx, SystemDatabase.MYSQL.dialect(), true, 0);
        String previousRoot = AppBaseConfig.ROOT_PATH;
        String previousCoverPath = AppBaseConfig.COVER_PATH;
        AppBaseConfig.ROOT_PATH = resourceRoot.toString();
        AppBaseConfig.COVER_PATH = "covers";
        try {
            Path coverDir = Files.createDirectories(Path.of(AppBaseConfig.getCoverPath()));
            Path shared = Files.writeString(coverDir.resolve("shared.png"), "shared cover");
            Path discarded = Files.writeString(coverDir.resolve("discard.png"), "discarded cover");
            Path active = Files.writeString(coverDir.resolve("active.png"), "active cover");

            tx.executeWithoutResult(status -> {
                for (long id = 1; id <= 4; id++) assets.catalog.backfill(AssetSource.PROJECT, id);
            });
            cleanup.collect();
            assertTrue(Files.exists(shared));
            assertTrue(Files.exists(active));
            assertFalse(Files.exists(discarded));

            jdbc.update("update project set deleted = 1 where id = 2");
            tx.executeWithoutResult(status -> assets.catalog.sync(AssetSource.PROJECT, 2));
            cleanup.collect();
            assertFalse(Files.exists(shared));
            assertTrue(Files.exists(active));
        } finally {
            AppBaseConfig.ROOT_PATH = previousRoot;
            AppBaseConfig.COVER_PATH = previousCoverPath;
        }
    }
}
