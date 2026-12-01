/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerSceneNavigation, DesignerWorkspaceRuntime} from '@datavisool/sdk/plugin/contracts/designerSession';
import {DesignerMode} from '@datavisool/sdk/types';
import {runInAction} from 'mobx';
import type DesignerProjectView from './designer/loader/DesignerProjectView.ts';
import DesignerManager from './designer/manager/DesignerManager.ts';
import {readRepeatedCanvasManager} from './framework/core/componentCanvasHost.ts';
import {createEditingScene, disposeEditingScene} from '../editingScene.ts';

export function createWorkspaceRuntime(
    loader: DesignerProjectView,
    navigation: DesignerSceneNavigation<DesignerManager>,
    ownsEditor: () => boolean,
    canWrite: () => boolean,
    trackOperation: <T>(operation: Promise<T>) => Promise<T>,
): DesignerWorkspaceRuntime<DesignerManager> {
    return {
        navigation, ownsEditor, canWrite, trackOperation,
        get loaded() { return loader.loaded; },
        readRoot: () => loader.designerManager,
        setRoot(canvas) { loader.designerManager = canvas; },
        readSnapshot: canvas => canvas.readSceneModel()?.snapshot() ?? canvas.getData(),
        showCanvas(canvas) {
            const environment = window.DATAVISOOL_ENV;
            environment.mainManger = loader.designerManager;
            environment.currentManager = canvas;
            environment.controllers = canvas.layerManager.controllers;
        },
        createCanvas(scene, data, access) {
            const canvas = new DesignerManager(scene, loader.runtimeContext, loader.model, navigation);
            canvas.projectLoading = access && loader.strategy
                ? {strategy: loader.strategy, dataAccess: access}
                : loader.designerManager.projectLoading;
            try {
                runInAction(() => canvas.init(data, DesignerMode.EDIT));
                return canvas;
            } catch (error) {
                try { canvas.destroy(); } catch (cleanupError) {
                    throw new AggregateError([error, cleanupError], '创建和清理场景运行实例失败。');
                }
                throw error;
            }
        },
        disposeCanvas: canvas => canvas.destroy(),
        renameCanvas(canvas, name) {
            runInAction(() => { canvas.name = name; });
        },
        readNestedCanvas(parent, layerId) {
            const {layerConfigs, controllers} = parent.layerManager;
            if (layerConfigs[layerId]?.type !== 'LoopContainer') return;
            const controller = controllers[layerId] as ({seedEditSampleData?(): void} & object) | undefined;
            const canvas = readRepeatedCanvasManager(controller);
            return canvas && {canvas, seedSampleData: () => controller?.seedEditSampleData?.()};
        },
        readNestedLayerId(parent, child) {
            return Object.entries(parent.layerManager.controllers)
                .find(([, controller]) => readRepeatedCanvasManager(controller) === child)?.[0];
        },
        createEditingScene(canvas, version, isActive, isWritable, events) {
            const scene = createEditingScene(canvas, version, isActive, events.blueprintChanged, events.layerChanged, isWritable);
            return {scene, dispose: () => disposeEditingScene(scene)};
        },
    };
}
