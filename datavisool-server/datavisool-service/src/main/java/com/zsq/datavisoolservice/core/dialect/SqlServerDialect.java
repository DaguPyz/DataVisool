/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.core.dialect;

import java.util.regex.Pattern;

public final class SqlServerDialect implements DatabaseDialect {
    private static final Pattern LOCK = Pattern.compile("(?i)\\s+for\\s+(update|share)\\s*$");
    private static final Pattern LIMIT = Pattern.compile("(?i)\\s+limit\\s+(\\d+)\\s*$");
    private static final Pattern SELECT = Pattern.compile("(?i)^\\s*select\\s+(?:distinct\\s+)?");
    // The locked queries are all unaliased single-table selects. Reject other shapes
    // rather than accidentally locking a different table (e.g. in a subquery).
    private static final Pattern SINGLE_TABLE = Pattern.compile(
            "(?i)^\\s*select\\s+[^()]+?\\s+from\\s+(?:\\[user]|[a-z_][a-z_0-9]*)(?=\\s+(?:where|order)\\b|\\s*$)");

    @Override
    public String userTable() {
        return "[user]";
    }

    @Override
    public String select(String sql) {
        var lock = LOCK.matcher(sql);
        if (lock.find()) {
            sql = sql.substring(0, lock.start());
            var table = SINGLE_TABLE.matcher(sql);
            if (!table.find()) throw new IllegalArgumentException("Unsupported locking SELECT");
            String hint = "update".equalsIgnoreCase(lock.group(1)) ? "UPDLOCK" : "REPEATABLEREAD";
            sql = sql.substring(0, table.end()) + " WITH (" + hint + ")" + sql.substring(table.end());
        }
        var limit = LIMIT.matcher(sql);
        if (!limit.find()) return sql;
        var select = SELECT.matcher(sql);
        if (!select.find()) throw new IllegalArgumentException("Unsupported limited SELECT");
        return select.group() + "TOP (" + limit.group(1) + ") " + sql.substring(select.end(), limit.start());
    }

    @Override
    public String migrationTableSql() {
        return """
                IF OBJECT_ID(N'dbo.migration_history', N'U') IS NULL
                CREATE TABLE dbo.migration_history (
                  id varchar(32) NOT NULL PRIMARY KEY,
                  version nvarchar(128) NOT NULL,
                  file_name nvarchar(255) NOT NULL,
                  execute_user nvarchar(128) NOT NULL,
                  execute_date datetime2(3) NOT NULL,
                  success smallint NOT NULL
                )
                """;
    }
}
