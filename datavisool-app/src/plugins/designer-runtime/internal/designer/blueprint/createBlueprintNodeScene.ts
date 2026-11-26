/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {DesignerMode} from '@datavisool/sdk/types';
import type {BlueprintNodeRuntimeScene} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {cloneDeep} from 'lodash';
import type AbstractDesignerController from '@/framework/core/AbstractDesignerController.ts';
import type DesignerManager from '../manager/DesignerManager.ts';

/** Give a node access to the layers of its own runtime scene. */
export function createBlueprintNodeScene(manager: DesignerManager, isActive: () => boolean): BlueprintNodeRuntimeScene {
    return {
        readLayers() {
            return isActive() ? cloneDeep(manager.layerManager.layerConfigs) : {};
        },
        setLayerVisible(id, visible) {
            if (isActive()) manager.layerManager.controllers[id]?.setVisible(visible);
        },
        mountLayer(id, container) {
            if (!isActive()) return () => {};
            const layer = manager.layerManager.layerConfigs[id];
            const source = manager.layerManager.controllers[id];
            const Controller = layer?.type && manager.runtimeContext?.registry.definitions[layer.type]?.getController();
            if (!layer || !source || !Controller) return () => {};
            const controller = new Controller() as AbstractDesignerController | null;
            if (!controller) return () => {};
            const config = source.config;
            const executor = manager.bpExecutor;
            controller.designerManager = manager;
            controller.bpExecutor = executor;
            let cancelled = false;
            let settled = false;
            let destroyed = false;
            const destroy = () => {
                if (destroyed) return;
                destroyed = true;
                try { controller.destroy(); }
                catch (error) { console.error('popup component controller destroy failed', error); }
            };
            const isMounted = () => !cancelled && isActive();

            void Promise.resolve().then(() => {
                if (isMounted()) return controller.create(container, config, executor);
            }).then(() => {
                settled = true;
                if (!isMounted()) { destroy(); return; }
                controller.setVisible(!layer.hide);
                if (manager.mode !== DesignerMode.EDIT) {
                    if (typeof controller.changeData === 'function') {
                        controller.changeData = new Proxy(controller.changeData, {
                            apply(target, thisArg, args) {
                                if (isMounted()) executor.triggerComponentEvent(id, 'dataChange', args[0], controller.index);
                                return Reflect.apply(target, thisArg, args);
                            },
                        });
                    }
                    controller.registerEvent();
                }
                controller.loadComponentData();
                controller.updateFilter(controller.getConfig()?.filter);
            }).catch(error => {
                settled = true;
                if (isMounted()) console.error('popup component render failed', error);
                destroy();
            });
            return () => {
                cancelled = true;
                if (settled) destroy();
            };
        },
    };
}
