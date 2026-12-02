/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {ComponentControllerHost} from '@/plugins/designer-runtime/internal/framework/core/ComponentControllerHost.ts';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {waitFor} from '@testing-library/react';
import {DesignerMode} from '@datavisool/sdk/types';
import {createDataSourceFixture, FixtureDataUpdater as ComponentDataUpdater} from './support/dataSourceFixture.ts';
import {AbstractDesignerController} from '@datavisool/sdk/core';
import GlobalVariable from '@/plugins/designer-runtime/internal/designer/left/global-variable/GlobalVariable';


class TestController extends AbstractDesignerController<unknown, any> {
    changeData = vi.fn();
    update(config: any) { this.config = config; }
    getConfig() { return this.config; }
}
const makeManager = (value: unknown, id = 'shared-id') => {
    const variable = new GlobalVariable(id, 'amount', value, true, ['component']);
    return {
        runtimeContext: {dataSources: createDataSourceFixture()},
        isRuntimeActive: () => true,
        isRuntimeEffectActive: () => true,
        globalVariableManager: {globalVariableInstance: {[id]: variable}},
        layerManager: {layerConfigs: {}, controllers: {}},
    };
};
const previousEnv = window.DATAVISOOL_ENV;
afterEach(() => { window.DATAVISOOL_ENV = previousEnv; vi.restoreAllMocks(); });

describe('page scoped component data', () => {
    it('loads each page variable even when the IDs collide, and does not fall back to the outer page', async () => {
        const outer = makeManager('outer');
        const inner = makeManager('inner');
        window.DATAVISOOL_ENV = {mode: DesignerMode.PREVIEW, currentManager: outer} as any;
        const receivedOuter = vi.fn(); const receivedInner = vi.fn(); const missing = vi.fn();
        const a = new ComponentDataUpdater(receivedOuter, vi.fn(), outer as any);
        const b = new ComponentDataUpdater(receivedInner, vi.fn(), inner as any);
        const c = new ComponentDataUpdater(vi.fn(), missing, makeManager('other', 'another-id') as any);
        const config = {sourceType: 'globalVariable', globalVariable: {gvId: 'shared-id'}} as any;
        try {
            a.run(config); b.run(config); c.run(config);
            await waitFor(() => { expect(receivedOuter).toHaveBeenCalledWith('outer'); expect(receivedInner).toHaveBeenCalledWith('inner'); });
            expect(missing).toHaveBeenCalledOnce();
        } finally { a.destroy(); b.destroy(); c.destroy(); }
    });

    it('uses the owning page for API and database variable expressions', () => {
        const outer = makeManager('outer'); const inner = makeManager('inner');
        window.DATAVISOOL_ENV = {mode: DesignerMode.PREVIEW, currentManager: outer} as any;
        const sources = createDataSourceFixture();
        const readVariable = (key: string) => key === 'amount'
            ? {value: inner.globalVariableManager.globalVariableInstance['shared-id'].getGlobalVariable().value} : undefined;
        expect(sources.getSource('api')?.prepareTest?.({url: '/#{amount}', params: {}, headers: {}}, readVariable)).toMatchObject({url: '/inner'});
        expect(sources.getSource('database')?.prepareTest?.({sql: 'select #{amount}'}, readVariable)).toMatchObject({sql: 'select inner'});
    });

    it('loads data through the host controller and refreshes it when the owning variable changes', async () => {
        const outer = makeManager('outer'); const inner = makeManager('inner');
        window.DATAVISOOL_ENV = {mode: DesignerMode.PREVIEW, currentManager: outer} as any;
        const controller = new TestController();
        const executor = {triggerComponentEvent: vi.fn()} as any;
        await controller.create(document.createElement('div'), {base: {id: 'component'}, data: {sourceType: 'globalVariable', globalVariable: {gvId: 'shared-id'}}}, executor);
        controller.bindHost(new ComponentControllerHost(controller, {
            createUpdater: (success, fail) => new ComponentDataUpdater(success, fail, inner as any),
        }));
        const variable = inner.globalVariableManager.globalVariableInstance['shared-id'];
        variable.start({controllers: {component: controller}, manager: inner as any}, executor);
        try {
            controller.loadComponentData();
            await waitFor(() => expect(controller.changeData).toHaveBeenCalledWith('inner'));
            variable.setValue('updated');
            await waitFor(() => expect(controller.changeData).toHaveBeenCalledWith('updated'));
            expect(controller.changeData).not.toHaveBeenCalledWith('outer');
        } finally { variable.stop(); controller.destroy(); }
    });
});
