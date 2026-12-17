/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {cloneDeep} from 'lodash';
import type {DesignerController} from '@datavisool/sdk/core';
import type {DesignerComponentCanvasHost} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ProjectLoadOperation} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode, DesignerScene} from '@datavisool/sdk/types';
import DataUtil from '@/util/DataUtil.ts';
import {componentEmitsLoaded, isComponentReady, onComponentReady} from './ComponentLoadTracker.ts';
import CanvasRender from '../../designer/left/layer-list/CanvasRender.ts';
import DesignerManager from '../../designer/manager/DesignerManager.ts';

const repeatedCanvases = new WeakMap<object, DesignerManager>();

export function readRepeatedCanvasManager(controller: object | undefined): DesignerManager | undefined {
    return controller && repeatedCanvases.get(controller);
}

function readCanvasSize(manager: DesignerManager) {
    const {width, height} = manager.canvasManager.canvasConfig ?? {};
    return {width, height};
}

export function createComponentCanvasHost(owner: DesignerManager, controller: DesignerController): DesignerComponentCanvasHost {
    // Keep the outer application's editing policy for components embedded in a referenced canvas.
    const mode = window.DATAVISOOL_ENV?.mode ?? owner.mode;
    return {
        mode,
        createRepeatedCanvas(data, {id, name}) {
            if (repeatedCanvases.has(controller)) throw new Error('This component already owns a repeated canvas.');
            const manager = new DesignerManager(DesignerScene.LOOP_CONTAINER, owner.runtimeContext, owner.projectModel, owner.navigation);
            manager.projectLoading = owner.projectLoading;
            manager.variableOwner = owner.variableOwner ?? owner;
            try {
                manager.init(data, mode);
                manager.id = id;
                manager.name = name;
            } catch (error) {
                manager.destroy();
                throw error;
            }
            const parentModel = owner.readSceneModel();
            const nestedModel = manager.readSceneModel();
            let detach: (() => void) | undefined;
            try {
                if (parentModel && nestedModel) detach = parentModel.attachRepeatedScene(id, nestedModel);
            } catch (error) {
                manager.destroy();
                throw error;
            }
            repeatedCanvases.set(controller, manager);
            const loaded = new WeakSet<DesignerController>();
            return {
                readSize: () => readCanvasSize(manager),
                readFilterStyle: () => manager.globalFilterManger.getFilterStyle(),
                render: index => CanvasRender.buildCanvasComponents(manager, '-loop', index),
                snapshot: () => manager.getData(),
                isEffectActive: manager.isRuntimeEffectActive,
                async updateItemData(index, value, isCurrent) {
                    const {controllers, layerConfigs} = manager.layerManager;
                    let pending = false;
                    for (const layer of Object.values(layerConfigs)) {
                        if (!isCurrent()) return false;
                        if (!layer.id || layer.type === 'group') continue;
                        const child = controllers[`${layer.id}_${index}`];
                        if (!child) {
                            pending = true;
                            continue;
                        }
                        const data = child.config?.data;
                        if (!data || typeof child.changeData !== 'function') continue;
                        data.staticData ??= {};
                        data.staticData.value = cloneDeep(value);
                        const result = await DataUtil.getStaticDataAsync(data.staticData);
                        if (!isCurrent()) return false;
                        if (controllers[`${layer.id}_${index}`] !== child) {
                            pending = true;
                            continue;
                        }
                        try {
                            child.changeData(result);
                        } catch (error) {
                            console.error('循环项数据更新失败', {componentId: layer.id, componentType: layer.type, error});
                        }
                    }
                    return !pending;
                },
                watchItemLoads() {
                    if (mode === DesignerMode.EDIT) return () => {};
                    const triggerLoaded = (child: DesignerController) => {
                        const {id, type} = child.config?.base ?? {};
                        if (!id || type === 'MapLibreGis' || componentEmitsLoaded(child)
                            || !manager.isRuntimeEffectActive() || !isComponentReady(child) || loaded.has(child)) return;
                        loaded.add(child);
                        manager.bpExecutor.triggerComponentEvent(id, 'loaded', child.config, child.index);
                    };
                    const {controllers} = manager.layerManager;
                    Object.values(controllers).forEach(triggerLoaded);
                    return onComponentReady(manager, child => {
                        if (Object.values(controllers).includes(child)) triggerLoaded(child);
                    });
                },
                dispose() {
                    repeatedCanvases.delete(controller);
                    try { detach?.(); } finally { manager.destroy(); }
                },
            };
        },
        async openReferencedCanvas(projectId, signal) {
            const strategy = owner.projectLoading?.strategy;
            const context = owner.runtimeContext;
            if (!strategy || !context) throw new Error('大屏引用缺少所属项目的加载插件');
            const {default: DesignerProjectView} = await import('../../designer/loader/DesignerProjectView.ts');
            signal.throwIfAborted();
            const mode = strategy.mode === DesignerMode.EDIT ? DesignerMode.PREVIEW : strategy.mode;
            const view = new DesignerProjectView(mode, context, strategy);
            const manager = view.designerManager;
            let load: ProjectLoadOperation | undefined;
            const dispose = () => {
                signal.removeEventListener('abort', disposeOnAbort);
                try { load?.cancel(); } finally { manager.destroy(); }
            };
            const disposeOnAbort = () => {
                try { dispose(); } catch (error) { console.error('释放引用大屏失败', error); }
            };
            signal.addEventListener('abort', disposeOnAbort, {once: true});
            try {
                load = strategy.createLoad(view);
                await load.load(projectId, {referenced: true, releaseScope: owner.projectLoading?.dataAccess.releaseScope});
                signal.throwIfAborted();
                return {
                    readSize: () => readCanvasSize(manager),
                    readFilterStyle: () => manager.globalFilterManger.getFilterStyle(),
                    render: () => CanvasRender.buildCanvasComponents(manager, 'screen-reference'),
                };
            } catch (error) {
                if (!signal.aborted) dispose();
                throw error;
            }
        },
    };
}
