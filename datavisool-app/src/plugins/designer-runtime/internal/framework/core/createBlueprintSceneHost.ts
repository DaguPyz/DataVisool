/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {DesignerMode} from '@datavisool/sdk/types';
import type {BlueprintRuntimeHost} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {BlueprintNodeRuntimeScene} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {cloneDeep} from 'lodash';
import type {AbstractDesignerController} from '@datavisool/sdk/core';
import type DesignerManager from '../../designer/manager/DesignerManager.ts';
import {beginComponentLoadEvents, dispatchGlobalComponentLoads, isComponentReady} from './ComponentLoadTracker.ts';
import {createComponentCanvasHost} from './componentCanvasHost.ts';
import {bindComponentControllerHost} from './ComponentControllerHost.ts';

export function createBlueprintSceneHost(manager: DesignerManager): BlueprintRuntimeHost {
    return {
        isActive: manager.isRuntimeActive,
        isEffectActive: manager.isRuntimeEffectActive,
        createNodeScene: isActive => createBlueprintNodeScene(manager, isActive),
        runLayerAction(id, actionId, value, index) {
            const {controllers, layerConfigs} = manager.layerManager;
            const controller = controllers[index == null ? id : `${id}_${index}`];
            const type = layerConfigs[id]?.type;
            if (!controller || !type) return;
            const action = manager.runtimeContext.registry.definitions[type]?.getActionList()?.find(action => action.id === actionId);
            action?.handler(controller, value);
        },
        writeVariable(id, value) {
            const owner = manager.variableOwner ?? manager;
            owner.globalVariableManager.globalVariableInstance[id]?.setValue(value);
        },
        beginComponentLoads: () => beginComponentLoadEvents(manager),
        areComponentsReady() {
            const {controllers, layerConfigs} = manager.layerManager;
            return Object.keys(layerConfigs).every(id => controllers[id])
                && Object.values(controllers).every(isComponentReady);
        },
        emitComponentLoads: () => dispatchGlobalComponentLoads(manager),
        startVariableEffects(isEnabled, isActive) {
            for (const variable of Object.values(manager.globalVariableManager.globalVariableInstance)) {
                if (!isActive()) return;
                if (isEnabled(variable.id)) variable.start({controllers: manager.layerManager.controllers, manager}, manager.bpExecutor);
            }
        },
    };
}

/** Give a node access to the layers of its own runtime scene. */
function createBlueprintNodeScene(manager: DesignerManager, isActive: () => boolean): BlueprintNodeRuntimeScene {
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
            const registry = manager.runtimeContext.registry;
            const definition = layer?.type && registry.readComponentDefinition(layer.type);
            const Controller = definition && definition.getController();
            if (!layer || !source || !definition || !Controller) return () => {};
            const controller = new Controller() as AbstractDesignerController | null;
            if (!controller) return () => {};
            const config = source.config;
            const executor = manager.bpExecutor;
            const hosted = registry.hostedComponents.get(layer.type!);
            controller.bpExecutor = executor;
            let cancelled = false;
            let settled = false;
            let destroyed = false;
            let untrackReactMount: (() => void) | undefined;
            const destroy = () => {
                if (destroyed) return;
                destroyed = true;
                untrackReactMount?.();
                try { controller.destroy(); }
                catch (error) { console.error('popup component controller destroy failed', error); }
            };
            const dispose = () => {
                cancelled = true;
                if (settled || untrackReactMount) destroy();
            };
            untrackReactMount = registry.trackReactMount(layer.type!, definition, dispose);
            const isMounted = () => !cancelled && isActive();

            void Promise.resolve().then(() => {
                if (!isMounted()) return;
                bindComponentControllerHost(controller, manager, !hosted);
                hosted?.bindCanvas(controller, createComponentCanvasHost(manager, controller));
                return controller.create(container, config, executor);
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
            return dispose;
        },
    };
}
