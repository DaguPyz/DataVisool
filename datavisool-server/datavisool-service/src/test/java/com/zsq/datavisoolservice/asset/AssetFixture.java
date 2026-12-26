/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;

public final class AssetFixture {
    /** Count payloads, including abandoned package directories. Shared calendar folders may stay empty. */
    public static long storedItems(Path root) throws IOException {
        try (var paths = Files.walk(root, 4)) {
            return paths.skip(1).filter(path -> !Files.isDirectory(path, LinkOption.NOFOLLOW_LINKS)
                    || !root.relativize(path).toString().replace('\\', '/').matches("[0-9]{4}(/[0-9]{2}){0,2}")).count();
        }
    }

    public final AssetCatalog catalog;
    public final AssetVersions versions;
    public final AssetTickets tickets;
    public final ReleaseAssets releases;
    public final AssetDocument documents = new AssetDocument("");

    public AssetFixture(JdbcTemplate jdbc, Object... services) {
        new ResourceDatabasePopulator(new ClassPathResource("migration/mysql/V2026.12.17.1__asset_references.sql"))
                .execute(jdbc.getDataSource());
        jdbc.update("insert into asset_migration(stage,last_id,finished) values('READY',0,1)");
        versions = new AssetVersions(jdbc);
        catalog = new AssetCatalog(jdbc, SystemDatabase.MYSQL.dialect(), versions, documents);
        tickets = new AssetTickets(jdbc, SystemDatabase.MYSQL.dialect());
        releases = new ReleaseAssets(catalog, jdbc, documents, versions, tickets, SystemDatabase.MYSQL.dialect());
        for (Object service : services) ReflectionTestUtils.setField(service, "assets", catalog);
    }
}
