/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {IDatabase} from '@datavisool/sdk/types';

/** Database options maintained by the Web application and its release service. */
export interface WebDatabaseConfig extends IDatabase {
    runtimeDataSourceId?: string;
    allowSqlScript?: boolean;
}

export interface IDataSource {
    id?: string;
    key?: string;
    name?: string;
    type?: string;
    username?: string;
    password?: string;
    ip?: string;
    port?: string;
    databaseName?: string;
    url?: string;
    des?: string;
    allowSqlScript?: boolean;
}
