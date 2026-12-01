/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useCallback, useRef, type ReactNode} from 'react';
import {cloneDeep} from 'lodash';
import {runInAction} from 'mobx';
import type {DesignerLayerRenderer, DesignerLayerRendererProps} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ILayerItem} from '@datavisool/sdk/types';
import type DesignerManager from '../../designer/manager/DesignerManager.ts';
import {markComponentPending, markComponentReady} from './ComponentLoadTracker.ts';
import RenderErrorBoundary from '@/util/RenderErrorBoundary.tsx';

export default function LayerRendererHost({manager, renderer, layer, index, children}: {
    manager: DesignerManager;
    renderer: DesignerLayerRenderer;
    layer: ILayerItem;
    index?: number;
    children: ReactNode;
}) {
    const {View, definition} = renderer;
    const id = layer.id ?? '';
    const {type} = layer;
    const layerRef = useRef(layer);
    layerRef.current = layer;
    const {layerManager, bpExecutor} = manager;
    const renderKey = layerManager.getRenderKey(id);
    const mount = useCallback<DesignerLayerRendererProps['mount']>((controller, initialize) => {
        if (!id || !manager.isRuntimeActive()) return () => {};
        const {controllers, elemConfigs} = layerManager;
        const instanceKey = index == null ? id : `${id}_${index}`;
        const editable = layerManager.usesEditableLayout();
        const previous = editable ? undefined : controllers[instanceKey]?.getConfig();
        const config = cloneDeep(previous ?? layerManager.readComponentConfig(id) ?? definition.getInitConfig());
        config.base = {...config.base, id, name: config.base?.name ?? layerRef.current.name, type: config.base?.type ?? type};
        layerManager.rememberMountedComponentConfig(id, config);
        const abort = new AbortController();
        const generation = manager.getRuntimeGeneration();
        const isCurrent = () => !abort.signal.aborted && controllers[instanceKey] === controller
            && manager.runtimeContext?.registry.layerRenderers.get(type ?? '') === renderer
            && !layerManager.getControllerIdentity(controller).destroyed && manager.isRuntimeActive(generation);

        markComponentPending(controller, {emitsLoaded: true});
        controller.config = config;
        controller.index = index;
        runInAction(() => {
            controllers[id] = controllers[instanceKey] = controller;
        });
        layerManager.registerComponentControllerBinding(controller, id, renderKey, definition, bpExecutor, index);

        function dispose() {
            if (abort.signal.aborted) return;
            abort.abort();
            runInAction(() => {
                if (controllers[id] === controller) delete controllers[id];
                if (controllers[instanceKey] === controller) delete controllers[instanceKey];
            });
            if (!editable && elemConfigs && !controllers[id] && layerManager.layerConfigs[id]
                && layerManager.getRenderKey(id) === renderKey && !(id in elemConfigs)) {
                elemConfigs[id] = cloneDeep(controller.getConfig() ?? config);
            }
            layerManager.destroyController(controller);
        }

        void (async () => {
            try {
                await initialize({
                    config,
                    signal: abort.signal,
                    emit(event, data) {
                        if (isCurrent() && manager.isRuntimeEffectActive(generation))
                            bpExecutor.triggerComponentEvent(id, event, data, index);
                    },
                });
                if (!isCurrent()) return;
                if (!editable && elemConfigs && controllers[id] === controller) delete elemConfigs[id];
                markComponentReady(manager, controller);
            } catch (error) {
                if (abort.signal.aborted) return;
                console.error('Layer renderer initialization failed', error);
                dispose();
            }
        })();
        return dispose;
    }, [id, layerManager, index, definition, renderKey, type, manager, bpExecutor, renderer]);

    return <RenderErrorBoundary>
        <View hidden={layer.hide} mode={manager.mode} mount={mount}>{children}</View>
    </RenderErrorBoundary>;
}
