/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, describe, expect, it, vi} from 'vitest';
vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {} removeEventListener() {} postMessage() {} terminate() {}
    }, configurable: true});
});
import {AnchorPointType, DesignerMode, DesignerScene} from '@datavisool/sdk/types';
import {AntdBaseDesignerController} from '@/comps/antd-common/AntdBaseDesignerController';
import {createRuntimeWithNavigation} from './support/sceneNavigationFixture.ts';
import DesignerManager from '@/plugins/designer-runtime/internal/designer/manager/DesignerManager';

import {builtinInstance} from './support/builtinComponentDefinition.ts';


const originalEnv = Object.getOwnPropertyDescriptor(window, 'DATAVISOOL_ENV');
afterEach(() => {
    if (originalEnv) Object.defineProperty(window, 'DATAVISOOL_ENV', originalEnv);
    else delete (window as any).DATAVISOOL_ENV;
});

describe('events from components in a loop', () => {
    it('forwards switch values and the correct index; outside loops the index stays undefined', () => {
        for (const index of [2, undefined]) {
            const controller = builtinInstance('base-switch') as any;
            const executor = {triggerComponentEvent: vi.fn()};
            const instance = {setEventHandler: vi.fn()};
            controller.index = index;
            controller.config = {base: {id: 'switch'}};
            controller.bpExecutor = executor;
            controller.instance = instance;
            controller.registerEvent();
            const handlers = instance.setEventHandler.mock.calls[0][0];
            handlers.change(true);
            handlers.off();
            expect(executor.triggerComponentEvent.mock.calls).toEqual([
                ['switch', 'change', true, index],
                ['switch', 'off', controller.config, index],
            ]);
        }
    });

    it('forwards chart element data and its loop index', () => {
        const controller = new (AntdBaseDesignerController as any)();
        const executor = {triggerComponentEvent: vi.fn()};
        const handlers: Record<string, (...args: any[]) => void> = {};
        controller.index = 3;
        controller.config = {base: {id: 'chart'}};
        controller.bpExecutor = executor;
        controller.instance = {on: (event: string, handler: (...args: any[]) => void) => { handlers[event] = handler; }};
        controller.registerEvent();
        handlers['element:click']({data: {data: {value: 42}}});
        expect(executor.triggerComponentEvent).toHaveBeenCalledWith('chart', 'elementClick',
            {selectedData: {value: 42}, base: {id: 'chart'}}, 3);
    });

    it('executes the blueprint action on the matching loop instance', () => {
        const runtime = createRuntimeWithNavigation();
        try {
            const action = vi.fn();
            runtime.registry.definitions.example = {getActionList: () => [{id: 'update', handler: action}]} as any;
            const target0 = {name: 'first', destroy: vi.fn()}, target2 = {name: 'third', destroy: vi.fn()};
            const manager = new DesignerManager(DesignerScene.DEFAULT, runtime);
            manager.init({
                layerManager: {layerConfigs: {target: {id: 'target', type: 'example'}}},
                bluePrintManager: {
                    pageId: 'loop-blueprint',
                    bpAPMap: {[`switch:change:${AnchorPointType.OUTPUT}`]: [`target:update:${AnchorPointType.INPUT}`]},
                    bpNodeLayoutMap: {target: {id: 'target', type: 'BPLayerNode'}},
                    bpNodeConfigMap: {target: {id: 'target', type: 'BPLayerNode'}},
                    bpAPLineMap: {}, bpLines: {},
                },
            } as any, DesignerMode.PREVIEW);
            manager.layerManager.controllers = {target_0: target0, target_2: target2} as any;
            const switchController = builtinInstance('base-switch') as any;
            const instance = {setEventHandler: vi.fn()};
            Object.assign(switchController, {index: 2, config: {base: {id: 'switch'}},
                bpExecutor: manager.bpExecutor, instance});
            switchController.registerEvent();
            instance.setEventHandler.mock.calls[0][0].change(true);
            expect(action).toHaveBeenCalledOnce();
            expect(action).toHaveBeenCalledWith(target2, true);
        } finally {
            runtime.dispose();
        }
    });
});
