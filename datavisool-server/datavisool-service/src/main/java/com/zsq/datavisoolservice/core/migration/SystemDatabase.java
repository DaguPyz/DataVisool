/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.core.migration;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashSet;
import java.util.Set;

public enum SystemDatabase {
    MYSQL("mysql", "com.mysql.cj.jdbc.Driver", "migration"),
    POSTGRESQL("postgresql", "org.postgresql.Driver", "migration/postgresql");

    private final String protocol;
    private final String driver;
    private final String migrationDirectory;

    SystemDatabase(String protocol, String driver, String migrationDirectory) {
        this.protocol = protocol;
        this.driver = driver;
        this.migrationDirectory = migrationDirectory;
    }

    public String driver() {
        return driver;
    }

    public String jdbcUrl(String host, int port, String database) {
        String url = "jdbc:" + protocol + "://" + host + ":" + port + "/" + database;
        return this == MYSQL ? url + "?serverTimezone=GMT%2B8&useUnicode=true&characterEncoding=utf-8" : url;
    }

    String migrationPattern() {
        return "classpath:" + migrationDirectory + "/*.sql";
    }

    public static SystemDatabase forUrl(String url) {
        return url.startsWith("jdbc:postgresql:") ? POSTGRESQL : MYSQL;
    }

    /** Restrict inspection to the catalog and schema the application will actually use. */
    public static Set<String> tableNames(Connection connection) throws SQLException {
        Set<String> names = new HashSet<>();
        try (ResultSet tables = connection.getMetaData().getTables(connection.getCatalog(), connection.getSchema(), "%",
                new String[]{"TABLE", "VIEW", "PARTITIONED TABLE"})) {
            while (tables.next()) {
                names.add(tables.getString("TABLE_NAME"));
            }
        }
        return names;
    }
}
