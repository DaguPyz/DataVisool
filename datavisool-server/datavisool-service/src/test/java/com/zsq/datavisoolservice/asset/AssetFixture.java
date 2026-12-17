/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.util.ReflectionTestUtils;

public final class AssetFixture {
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
        catalog = new AssetCatalog(jdbc, SystemDatabase.MYSQL, versions, documents);
        tickets = new AssetTickets(jdbc, SystemDatabase.MYSQL);
        releases = new ReleaseAssets(catalog, jdbc, documents, versions, tickets);
        for (Object service : services) ReflectionTestUtils.setField(service, "assets", catalog);
    }
}
