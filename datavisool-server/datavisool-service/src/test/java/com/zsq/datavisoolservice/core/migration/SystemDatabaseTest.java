/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.core.migration;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import org.junit.jupiter.api.Test;

import java.sql.DriverManager;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class SystemDatabaseTest {
    private final DatabaseDialect sqlServer = SystemDatabase.SQLSERVER.dialect();

    @Test
    void eachDriverSelectsOnlyItsOwnMigrationDirectory() throws Exception {
        for (SystemDatabase db : SystemDatabase.values()) {
            String url = db.jdbcUrl("localhost", 1444, "sales", false);
            assertEquals(db, SystemDatabase.forUrl(url));
            assertEquals(db.driver(), DriverManager.getDriver(url).getClass().getName());
            assertEquals("classpath:migration/" + url.split(":")[1] + "/*.sql", db.migrationPattern());
            assertTrue(DatabaseMigration.hasMigrationScripts(db));
        }
        assertThrows(IllegalArgumentException.class, () -> SystemDatabase.forUrl("jdbc:unknown://host/db"));
    }

    @Test
    void sqlServerUsesTopAndLocksOnTheTableWithoutChangingPredicatesOrOrder() {
        String sql = "SELECT id, name FROM project_release WHERE deleted=0 AND (project_id=? OR group_id IS NULL)"
                + " ORDER BY update_time DESC,id DESC limit 1 for update";
        assertEquals("SELECT TOP (1) id, name FROM project_release WITH (UPDLOCK)"
                + " WHERE deleted=0 AND (project_id=? OR group_id IS NULL) ORDER BY update_time DESC,id DESC",
                sqlServer.select(sql));
        assertEquals("select id from [user] WITH (REPEATABLEREAD) where id=?",
                sqlServer.select("select id from [user] where id=? FOR SHARE"));
        assertEquals("select TOP (100) id from asset_version where id>? order by id",
                sqlServer.select("select id from asset_version where id>? order by id LIMIT 100\n"));
        assertEquals("select 'limit 1' as label", sqlServer.select("select 'limit 1' as label"));
        assertThrows(IllegalArgumentException.class, () -> sqlServer.select(
                "select a.id from project a join project b on a.pid=b.id for update"));
        for (var db : List.of(SystemDatabase.MYSQL, SystemDatabase.POSTGRESQL)) {
            assertEquals(sql, db.dialect().select(sql));
        }
    }

    @Test
    void usesDialectSpecificHistoryTimeAndAccountIdentifiers() {
        assertEquals("[user]", sqlServer.userTable());
        assertEquals("\"user\"", SystemDatabase.POSTGRESQL.dialect().userTable());
        assertEquals("`user`", SystemDatabase.MYSQL.dialect().userTable());
        assertTrue(sqlServer.migrationTableSql().contains("execute_date datetime2"));
        assertFalse(sqlServer.migrationTableSql().contains("IF NOT EXISTS"));
        assertTrue(SystemDatabase.MYSQL.dialect().migrationTableSql().contains("ENGINE=InnoDB"));
        assertFalse(SystemDatabase.POSTGRESQL.dialect().migrationTableSql().contains("ENGINE="));
    }
}
