/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import React from 'react';
import {act, cleanup, render} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {DesignerMode, DesignerScene, type ComponentBaseProps} from '@datavisool/sdk/types';
import GroupLayer from '@/plugins/group-layer/GroupLayer.tsx';
import GroupLayerController from '@/plugins/group-layer/GroupLayerController.ts';
import GroupLayerDefinition from '@/plugins/group-layer/GroupLayerDefinition.ts';
import DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext';
import DesignerManager from '@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts';
import LayerRendererHost from '@/plugins/designer-runtime/internal/framework/core/LayerRendererHost.tsx';

let runtime: DesignerRuntimeContext | undefined;
afterEach(() => {
    cleanup();
    runtime?.dispose();
    runtime = undefined;
    vi.restoreAllMocks();
});

function fixture(id: string, config?: ComponentBaseProps, index?: number) {
    runtime = new DesignerRuntimeContext();
    const manager = new DesignerManager(DesignerScene.DEFAULT, runtime);
    const layer = {id, type: 'group'};
    manager.init({layerManager: {
        layerConfigs: {[id]: layer},
        elemConfigs: config ? {[id]: config} : {},
    }}, DesignerMode.PREVIEW);
    runtime.registry.registerLayerRenderer({definition: new GroupLayerDefinition(), View: GroupLayer});
    const renderer = runtime.registry.layerRenderers.get('group')!;
    return {manager, view: <LayerRendererHost manager={manager} layer={layer} renderer={renderer} index={index}>{null}</LayerRendererHost>};
}

it('cleans up a group unmounted before initialization finishes and retains its config', async () => {
    let finish!: () => void;
    const creation = new Promise<void>(resolve => { finish = resolve; });
    vi.spyOn(GroupLayerController.prototype, 'createGroupLayerInstance').mockReturnValue(creation);
    const setVisible = vi.spyOn(GroupLayerController.prototype, 'setVisible');
    const config = {base: {id: 'group-1', type: 'group', name: '分组'}, filter: {enable: false}};
    const {manager, view: group} = fixture('group-1', config, 2);
    const view = render(group);
    expect(manager.layerManager.controllers['group-1_2']).toBeDefined();
    view.unmount();
    expect(manager.layerManager.controllers).toEqual({});
    expect(manager.layerManager.elemConfigs?.['group-1']).toEqual(config);
    await act(async () => { finish(); await creation; });
    expect(setVisible).not.toHaveBeenCalled();
    expect(manager.layerManager.elemConfigs?.['group-1']).toEqual(config);
});

it('does not remove a replacement controller when the pending group unmounts', () => {
    vi.spyOn(GroupLayerController.prototype, 'createGroupLayerInstance').mockReturnValue(new Promise(() => {}));
    const {manager, view: group} = fixture('group-2');
    const view = render(group);
    const replacement = new GroupLayerController();
    manager.layerManager.controllers['group-2'] = replacement;
    view.unmount();
    expect(manager.layerManager.controllers['group-2']).toBe(replacement);
    expect(manager.layerManager.elemConfigs).toEqual({});
});

it('removes the pending controller if group initialization fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(GroupLayerController.prototype, 'createGroupLayerInstance').mockRejectedValue(new Error('failed'));
    const {manager, view} = fixture('group-3');
    await act(async () => { render(view); });
    expect(manager.layerManager.controllers).toEqual({});
    expect(manager.layerManager.elemConfigs?.['group-3'].base.id).toBe('group-3');
});

it('forwards loaded and click for the group at loop index zero', async () => {
    const {manager, view} = fixture('group-4', undefined, 0);
    const event = vi.spyOn(manager.bpExecutor, 'triggerComponentEvent');
    const {container} = render(view);
    await act(async () => { container.querySelector<HTMLElement>('.component-group')!.click(); });
    const config = manager.layerManager.controllers['group-4_0'].getConfig();
    expect(event.mock.calls).toEqual([
        ['group-4', 'loaded', config, 0],
        ['group-4', 'click', config, 0],
    ]);
});
