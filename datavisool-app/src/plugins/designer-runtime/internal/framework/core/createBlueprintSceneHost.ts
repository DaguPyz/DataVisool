/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {DesignerMode} from '@datavisool/sdk/types';
import type {BlueprintRuntimeHost} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {DesignerReactController} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {BlueprintNodeRuntimeScene} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {cloneDeep} from 'lodash';
import type {DesignerController} from '@datavisool/sdk/core';
import type DesignerManager from '../../designer/manager/DesignerManager.ts';
import {beginComponentLoadEvents, dispatchGlobalComponentLoads, isComponentReady} from './ComponentLoadTracker.ts';
import {createComponentCanvasHost} from './componentCanvasHost.ts';
import {bindComponentControllerHost} from './ComponentControllerHost.ts';
import {mountReactComponent} from './mountReactComponent.ts';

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
            if (action) action.handler(controller, value);
            else if (manager.runtimeContext.registry.readReactDefinition?.(type)?.behavior.blueprint)
                (controller as DesignerReactController).runBlueprintAction?.(actionId, value);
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
            if (!layer?.type || !source) return () => {};
            const definition = registry.readComponentDefinition(layer.type);
            if (!definition) return () => {};
            const reactDefinition = registry.readReactDefinition(layer.type);
            const LegacyController = definition.getController?.();
            if (!reactDefinition && !LegacyController) return () => {};
            const config = source.config;
            if (!config) return () => {};
            const executor = manager.bpExecutor;
            const hosted = registry.hostedComponents.get(layer.type);
            const abort = new AbortController();
            const isMounted = () => !abort.signal.aborted && isActive();
            const legacy = !reactDefinition && LegacyController ? new LegacyController() : null;
            let controller: DesignerController | null = legacy;
            let legacyPending = false;

            function destroy() {
                const instance = controller;
                controller = null;
                try { instance?.destroy(); }
                catch (error) { console.error('popup component controller destroy failed', error); }
            }

            function dispose() {
                if (abort.signal.aborted) return;
                abort.abort();
                untrackCanvasComponentMount?.();
                if (!legacyPending) destroy();
            }
            const untrackCanvasComponentMount = registry.trackCanvasComponentMount(layer.type, definition, dispose);

            void Promise.resolve().then(async () => {
                if (!isMounted()) { dispose(); return; }
                if (reactDefinition) {
                    const instance = await mountReactComponent(reactDefinition, {
                        container, config: cloneDeep(config), mode: manager.mode,
                        emit(eventId, data) {
                            if (isMounted() && controller)
                                executor.triggerComponentEvent(controller.config?.base?.id ?? '', eventId, data, controller.index);
                        },
                    }, abort.signal);
                    if (!instance) return;
                    controller = instance;
                    if (!isMounted()) { destroy(); dispose(); return; }
                    instance.bpExecutor = executor;
                    bindComponentControllerHost(instance, manager, false);
                    instance.startViewEffects();
                } else if (legacy) {
                    legacy.bpExecutor = executor;
                    bindComponentControllerHost(legacy, manager, !hosted);
                    hosted?.bindCanvas(legacy, createComponentCanvasHost(manager, legacy));
                    legacyPending = true;
                    try { await legacy.create(container, config, executor); }
                    finally { legacyPending = false; }
                }
                if (!isMounted()) { destroy(); dispose(); return; }
                if (!controller) return;
                const instance = controller;
                instance.setVisible(!layer.hide);
                if (manager.mode !== DesignerMode.EDIT) {
                    if (typeof instance.changeData === 'function') {
                        instance.changeData = new Proxy(instance.changeData, {
                            apply(target, thisArg, args) {
                                if (isMounted()) executor.triggerComponentEvent(id, 'dataChange', args[0], instance.index);
                                return Reflect.apply(target, thisArg, args);
                            },
                        });
                    }
                    instance.registerEvent();
                }
                instance.loadComponentData();
                instance.updateFilter(instance.getConfig()?.filter);
            }).catch(error => {
                if (isMounted()) console.error('popup component render failed', error);
                destroy();
                dispose();
            });
            return dispose;
        },
    };
}
