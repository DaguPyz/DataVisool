/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.core.dialect;

/** SQL for the application database only. External data-source SQL is never passed here. */
public interface DatabaseDialect {
    String userTable();

    /** Internal single-table selects may end in LIMIT n, FOR UPDATE or FOR SHARE. */
    default String select(String sql) {
        return sql;
    }

    default String migrationTableSql() {
        return """
                CREATE TABLE IF NOT EXISTS migration_history (
                  id varchar(32) NOT NULL PRIMARY KEY,
                  version varchar(128) NOT NULL,
                  file_name varchar(255) NOT NULL,
                  execute_user varchar(128) NOT NULL,
                  execute_date timestamp NOT NULL,
                  success smallint NOT NULL
                )
                """;
    }
}
