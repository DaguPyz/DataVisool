/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.core.migration;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import com.zsq.datavisoolservice.core.dialect.MySqlDialect;
import com.zsq.datavisoolservice.core.dialect.PostgreSqlDialect;
import com.zsq.datavisoolservice.core.dialect.SqlServerDialect;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashSet;
import java.util.Set;

public enum SystemDatabase {
    MYSQL("mysql", "com.mysql.cj.jdbc.Driver", new MySqlDialect()),
    POSTGRESQL("postgresql", "org.postgresql.Driver", new PostgreSqlDialect()),
    SQLSERVER("sqlserver", "com.microsoft.sqlserver.jdbc.SQLServerDriver", new SqlServerDialect());

    private final String protocol;
    private final String driver;
    private final DatabaseDialect dialect;

    SystemDatabase(String protocol, String driver, DatabaseDialect dialect) {
        this.protocol = protocol;
        this.driver = driver;
        this.dialect = dialect;
    }

    public String driver() {
        return driver;
    }

    public DatabaseDialect dialect() {
        return dialect;
    }

    public String jdbcUrl(String host, int port, String database, boolean trustServerCertificate) {
        String base = "jdbc:" + protocol + "://" + host + ":" + port;
        if (this == SQLSERVER) {
            // SQL Server uses JDBC properties, not URL path segments. Escape closing braces.
            return base + ";databaseName={" + database.replace("}", "}}") + "};encrypt=true;trustServerCertificate="
                    + trustServerCertificate;
        }
        StringBuilder encoded = new StringBuilder();
        for (byte value : database.getBytes(StandardCharsets.UTF_8)) {
            int c = value & 0xff;
            if (c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9'
                    || c == '-' || c == '_' || c == '.') {
                encoded.append((char) c);
            } else {
                encoded.append('%').append(Character.forDigit(c >>> 4, 16)).append(Character.forDigit(c & 15, 16));
            }
        }
        String url = base + "/" + encoded;
        return this == MYSQL ? url + "?serverTimezone=GMT%2B8&useUnicode=true&characterEncoding=utf-8" : url;
    }

    String migrationPattern() {
        return "classpath:migration/" + protocol + "/*.sql";
    }

    boolean matches(String url) {
        String prefix = "jdbc:" + protocol + ":";
        return url.regionMatches(true, 0, prefix, 0, prefix.length());
    }

    public static SystemDatabase forUrl(String url) {
        for (SystemDatabase database : values()) {
            if (database.matches(url)) return database;
        }
        throw new IllegalArgumentException("不支持的应用数据库类型。");
    }

    /** Restrict inspection to the catalog and schema the application will actually use. */
    public static Set<String> tableNames(Connection connection) throws SQLException {
        Set<String> names = new HashSet<>();
        String schema = connection.getSchema();
        if ("Microsoft SQL Server".equals(connection.getMetaData().getDatabaseProductName()) && !"dbo".equalsIgnoreCase(schema)) {
            throw new SQLException("SQL Server 应用账号的默认架构须为 dbo。", "3F000");
        }
        try (ResultSet tables = connection.getMetaData().getTables(connection.getCatalog(), schema, "%",
                new String[]{"TABLE", "VIEW", "PARTITIONED TABLE"})) {
            while (tables.next()) {
                names.add(tables.getString("TABLE_NAME"));
            }
        }
        return names;
    }
}
