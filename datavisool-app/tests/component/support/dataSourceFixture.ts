/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginContext} from '@datavisool/sdk/plugin';
import type {DataSourcesService} from '@datavisool/sdk/plugin/contracts/dataSources';
import {createDataSourcePlugin} from '@/plugins/data-source/dataSourcePlugin.tsx';
import ComponentDataUpdater from '@/plugins/designer-runtime/internal/framework/core/tools/ComponentDataUpdater.ts';

export function createDataSourceFixture(): DataSourcesService {
    let service: DataSourcesService | undefined;
    createDataSourcePlugin().activate({
        provide: (_name: string, value: DataSourcesService) => { service = value; },
        onDispose() {},
    } as unknown as PluginContext);
    if (!service) throw new Error('Missing data source service.');
    return service;
}

export class FixtureDataUpdater extends ComponentDataUpdater {
    constructor(...[success, fail, manager]: ConstructorParameters<typeof ComponentDataUpdater>) {
        super(success, fail, manager, createDataSourceFixture());
    }
}
