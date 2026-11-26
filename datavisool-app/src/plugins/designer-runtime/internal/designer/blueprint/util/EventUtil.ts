/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type DesignerManager from "@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts";
import {isBlueprintNodeEnabled} from "@/plugins/designer-runtime/internal/designer/blueprint/util/BPNodeEnableUtil.ts";
import {beginComponentLoadEvents, dispatchGlobalComponentLoads, isComponentReady} from "./ComponentLoadTracker";

type StartupEffects = {
    waitTimer: ReturnType<typeof setInterval> | null;
    stopNodes: Set<() => void>;
};

const startupEffects = new WeakMap<DesignerManager, StartupEffects>();

/**
 * 事件工具类
 */
export default class EventUtil {

    /** Stop delayed global startup and blueprint timer events owned by a manager. */
    public static cancelGlobalEvent = (manager: DesignerManager): void => {
        const effects = startupEffects.get(manager);
        if (!effects)
            return;
        startupEffects.delete(manager);
        if (effects.waitTimer !== null) clearInterval(effects.waitTimer);
        const errors: unknown[] = [];
        for (const stop of effects.stopNodes) {
            try { stop(); } catch (error) { errors.push(error); }
        }
        if (errors.length) throw new AggregateError(errors, 'Failed to stop blueprint startup effects.');
    }

    /**
     * 触发全局事件
     * @param manager 设计器管理器
     */
    public static triggerGlobalEvent = (manager: DesignerManager) => {
        if (!manager.isRuntimeActive()) return;
        // A manager may be initialized again after a project reload. Only its
        // latest runtime session may emit startup or timer events.
        EventUtil.cancelGlobalEvent(manager);
        const effects: StartupEffects = {waitTimer: null, stopNodes: new Set()};
        startupEffects.set(manager, effects);
        const generation = manager.getRuntimeGeneration();
        const isRegistered = () => startupEffects.get(manager) === effects && manager.isRuntimeActive(generation);
        const isRuntimeActive = () => isRegistered() && manager.isRuntimeEffectActive(generation);
        let count = 0;
        beginComponentLoadEvents(manager);
        const disabledNodeIds = new Set<string>();
        manager.bluePrintManager?.bpPageMangers.forEach((pageManager) => {
            Object.entries(pageManager.bpNodeConfigMap ?? {}).forEach(([nodeId, config]) => {
                if (!isBlueprintNodeEnabled(config))
                    disabledNodeIds.add(nodeId);
            });
        });
        const triggerTimer = setInterval(() => {
            if (!isRuntimeActive()) {
                count++;
                return;
            }
            const controllers = manager.layerManager.controllers ?? {};
            const allReady = Object.keys(manager.layerManager.layerConfigs).every(id => !!controllers[id])
                && Object.values(controllers).every(isComponentReady);
            if (allReady || count > 100) {
                //触发组件加载完成事件
                dispatchGlobalComponentLoads(manager);
                if (!isRegistered()) return;
                if (!manager.isRuntimeEffectActive()) return;
                //触发蓝图事件
                manager.bluePrintManager?.bpPageMangers.forEach((pageManager) => {
                    if (!isRegistered()) return;
                    if (!manager.isRuntimeEffectActive()) return;
                    Object.values(pageManager?.bpNodeLayoutMap ?? {}).forEach((nodeLayout) => {
                        if (!isRegistered()) return;
                        if (!manager.isRuntimeEffectActive()) return;
                        const {id = ''} = nodeLayout;
                        if (disabledNodeIds.has(id))
                            return;
                        const controller = pageManager.bpNodeControllers[id];
                        if (!controller?.start || !controller.isEnabled()) return;
                        if (controller.stop) effects.stopNodes.add(() => controller.stop?.());
                        controller.start({
                            isCurrent: isRegistered,
                            isActive: isRuntimeActive,
                            emit(output, value) {
                                if (isRuntimeActive()) manager.bpExecutor?.triggerComponentEvent(id, output, value);
                            },
                        });
                    })
                })
                if (!isRegistered() || !manager.isRuntimeEffectActive()) return;
                //启动全局变量设定了自动更新的任务
                Object.values(manager.globalVariableManager.globalVariableInstance).forEach((gv) => {
                    if (!isRegistered() || !manager.isRuntimeEffectActive()) return;
                    if (disabledNodeIds.has(gv.id))
                        return;
                    gv.start(
                        {controllers: manager.layerManager.controllers, manager},
                        manager.bpExecutor
                    )
                })
                if (!isRegistered() || !manager.isRuntimeEffectActive()) return;
                clearInterval(triggerTimer);
                effects.waitTimer = null;
            }
            count++;
        }, 50);
        effects.waitTimer = triggerTimer;
    }
}
