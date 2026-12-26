/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.core.dialect;

public final class PostgreSqlDialect implements DatabaseDialect {
    @Override
    public String userTable() {
        return "\"user\"";
    }
}
