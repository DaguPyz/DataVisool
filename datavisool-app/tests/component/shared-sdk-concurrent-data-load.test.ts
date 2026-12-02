/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {ComponentControllerHost} from '@/plugins/designer-runtime/internal/framework/core/ComponentControllerHost.ts';
import {waitFor} from '@testing-library/react';
import {expect, it, vi} from 'vitest';
import {AbstractDesignerController} from '@datavisool/sdk/core';
import BPExecutor from '@/plugins/designer-runtime/internal/designer/blueprint/core/BPExecutor';
import {FixtureDataUpdater as ComponentDataUpdater} from './support/dataSourceFixture.ts';

class Controller extends AbstractDesignerController<unknown, any> {
    changeData = vi.fn();
    update(config: any) { this.config = config; }
    getConfig() { return this.config; }
}

it('loads data for multiple components that start at the same time', async () => {
    const first = new Controller();
    const second = new Controller();
    const manager = {isRuntimeEffectActive: () => true} as any;
    const executor = new BPExecutor({} as any);
    await first.create(document.createElement('div'), {data: {sourceType: 'static', staticData: {value: 'first'}}}, executor);
    await second.create(document.createElement('div'), {data: {sourceType: 'static', staticData: {value: 'second'}}}, executor);
    const attachUpdater = (controller: Controller) => controller.bindHost(new ComponentControllerHost(controller, {
        createUpdater: (success, fail) => new ComponentDataUpdater(success, fail, manager),
    }));
    attachUpdater(first);
    attachUpdater(second);
    try {
        first.loadComponentData();
        second.loadComponentData();
        await waitFor(() => {
            expect(first.changeData).toHaveBeenCalledWith('first');
            expect(second.changeData).toHaveBeenCalledWith('second');
        });
    } finally {
        first.destroy();
        second.destroy();
    }
});
