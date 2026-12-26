/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.core.dialect;

public final class MySqlDialect implements DatabaseDialect {
    @Override
    public String userTable() {
        return "`user`";
    }

    @Override
    public String migrationTableSql() {
        return DatabaseDialect.super.migrationTableSql() + " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
    }
}
