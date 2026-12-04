/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {DesignerMode, DesignerScene} from '@datavisool/sdk/types';
import ComponentContainer from '@/plugins/designer-runtime/internal/framework/core/ComponentContainer.tsx';
import DesignerManager from '@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts';
import {builtinDefinition} from './support/builtinComponentDefinition.ts';
import {createRuntimeWithNavigation} from './support/sceneNavigationFixture.ts';
import {startCanvasContextMenuFixture} from './support/contextMenuFixture.ts';

const originalEnv = Object.getOwnPropertyDescriptor(window, 'DATAVISOOL_ENV');
afterEach(() => {
    if (originalEnv) Object.defineProperty(window, 'DATAVISOOL_ENV', originalEnv);
    else Reflect.deleteProperty(window, 'DATAVISOOL_ENV');
});

it('runs a stored loaded and valueChange graph on the matching React instances in a repeated canvas', async () => {
    const application = await startCanvasContextMenuFixture();
    const runtime = createRuntimeWithNavigation();
    const manager = new DesignerManager(DesignerScene.LOOP_CONTAINER, runtime);
    builtinDefinition('base-input', runtime.registry);
    builtinDefinition('base-text', runtime.registry);
    window.DATAVISOOL_ENV = {mode: DesignerMode.PREVIEW} as typeof window.DATAVISOOL_ENV;

    const source = {id: 'source', type: 'BaseInput', name: '输入框', width: 180, height: 30, x: 0, y: 0};
    const target = {id: 'target', type: 'BaseText', name: '文本', width: 180, height: 30, x: 0, y: 30};
    const saved = {
        layerManager: {
            layerConfigs: {source, target},
            elemConfigs: {
                source: {base: {id: 'source', type: 'BaseInput'}, style: {}},
                target: {base: {id: 'target', type: 'BaseText'}, style: {}, data: {value: '旧文本'}, extension: {value: false}},
            },
        },
        bluePrintManager: {
            pageId: 'historical-loop',
            bpNodeLayoutMap: {
                source: {id: 'source', type: 'BPLayerNode'},
                target: {id: 'target', type: 'BPLayerNode'},
            },
            bpNodeConfigMap: {
                source: {id: 'source', type: 'BPLayerNode'},
                target: {id: 'target', type: 'BPLayerNode'},
            },
            bpAPMap: {'source:loaded:1': ['target:hide:0'], 'source:valueChange:1': ['target:updateData:0']},
            bpAPLineMap: {},
            bpLines: {},
        },
    };
    manager.init(saved as never, DesignerMode.PREVIEW);
    const view = render(<>
        {[0, 1].map(index => <ComponentContainer key={index} layer={source} designerManager={manager} index={index}/>)}
        {[0, 1].map(index => <ComponentContainer key={index} layer={target} designerManager={manager} index={index}/>)}
    </>);

    try {
        await waitFor(() => {
            expect(Object.keys(manager.layerManager.controllers)).toEqual(expect.arrayContaining(['target_0', 'target_1', 'source_0', 'source_1']));
        });
        const {target_0: first, target_1: second} = manager.layerManager.controllers;
        expect(first).not.toBe(second);
        manager.startBlueprintEffects();
        // The top-level loaded dispatcher sees the last instance for each layer; the loop host supplies
        // the other row's loaded event when that row is ready.
        manager.bpExecutor.triggerComponentEvent('source', 'loaded', manager.layerManager.controllers.source_0.getConfig(), 0);
        await waitFor(() => {
            expect(first.container?.style.visibility).toBe('hidden');
            expect(second.container?.style.visibility).toBe('hidden');
        });

        const inputs = screen.getAllByRole('textbox');
        await act(async () => fireEvent.change(inputs[1], {target: {value: '设备 42'}}));
        expect(first.getConfig()?.data.value).toBe('旧文本');
        expect(second.getConfig()?.data.value).toBe('设备 42');
        expect(second.getConfig()?.extension).toEqual({value: false});
    } finally {
        view.unmount();
        manager.destroy();
        runtime.dispose();
        await application.stop();
    }
});


it('uses the latest saved config and visibility when a component ref arrives after an edit', async () => {
    const application = await startCanvasContextMenuFixture();
    const runtime = createRuntimeWithNavigation();
    const manager = new DesignerManager(DesignerScene.DEFAULT, runtime);
    const definition = builtinDefinition('base-text', runtime.registry);
    const loadView = definition.loadView;
    let finish!: () => void;
    const gate = new Promise<void>(resolve => { finish = resolve; });
    const delayedLoad = vi.spyOn(definition, 'loadView').mockImplementation(async () => {
        await gate;
        return loadView();
    });
    const layer = {id: 'text', type: 'BaseText', name: '旧文本', width: 180, height: 30, hide: false};
    const config = {base: {id: 'text', type: 'BaseText'}, data: {value: '旧文本'}, extension: {value: false}};
    manager.init({layerManager: {layerConfigs: {text: layer}, elemConfigs: {text: config}}} as never, DesignerMode.EDIT);
    window.DATAVISOOL_ENV = {mode: DesignerMode.EDIT} as typeof window.DATAVISOOL_ENV;
    const view = render(<ComponentContainer layer={layer} designerManager={manager}/>);

    try {
        await waitFor(() => expect(delayedLoad).toHaveBeenCalledOnce());
        expect(manager.layerManager.controllers.text).toBeUndefined();
        manager.layerManager.replaceComponentConfigs({text: {...config, data: {value: '加载期间修改'}}});
        view.rerender(<ComponentContainer layer={{...layer, hide: true}} designerManager={manager}/>);
        finish();
        await waitFor(() => expect(manager.layerManager.controllers.text?.getConfig()).toEqual({
            ...config, data: {value: '加载期间修改'},
        }));
        expect(manager.layerManager.controllers.text.container?.style.visibility).toBe('hidden');
        expect(screen.getByText('加载期间修改')).toBeInTheDocument();
    } finally {
        finish();
        view.unmount();
        manager.destroy();
        runtime.dispose();
        await application.stop();
    }
});
