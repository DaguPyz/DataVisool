/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {BPExecutor} from '@datavisool/sdk/core';
import type {BlueprintRuntimeHost} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type BluePrintManager from '../manager/BluePrintManager.ts';
import {isBlueprintNodeEnabled} from './BPNodeEnableUtil.ts';

export function startBlueprintEffects(
    host: BlueprintRuntimeHost, graph: BluePrintManager, executor: BPExecutor, isSessionCurrent: () => boolean,
): () => void {
    let stopped = false;
    let attempts = 0;
    const stopNodes = new Set<() => void>();
    const isCurrent = () => !stopped && isSessionCurrent() && host.isActive();
    const isActive = () => isCurrent() && host.isEffectActive();
    host.beginComponentLoads();
    const disabledNodeIds = new Set<string>();
    for (const page of graph.bpPageMangers) {
        Object.entries(page.bpNodeConfigMap).forEach(([id, config]) => {
            if (!isBlueprintNodeEnabled(config)) disabledNodeIds.add(id);
        });
    }
    const isEnabled = (id: string) => !disabledNodeIds.has(id);

    const timer = setInterval(() => {
        const ready = attempts++ > 100;
        if (!isActive() || (!ready && !host.areComponentsReady())) return;
        host.emitComponentLoads();
        for (const page of graph.bpPageMangers) {
            for (const {id = ''} of Object.values(page.bpNodeLayoutMap)) {
                if (!isActive()) return;
                const node = page.bpNodeControllers[id];
                if (!isEnabled(id) || !node?.start || !node.isEnabled()) continue;
                if (node.stop) stopNodes.add(() => node.stop?.());
                node.start({
                    isCurrent, isActive,
                    emit(output, value) {
                        if (isActive()) executor.triggerComponentEvent(id, output, value);
                    },
                });
            }
        }
        if (!isActive()) return;
        host.startVariableEffects(isEnabled, isActive);
        if (isActive()) clearInterval(timer);
    }, 50);

    return () => {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
        const errors: unknown[] = [];
        for (const stop of stopNodes) {
            try { stop(); } catch (error) { errors.push(error); }
        }
        stopNodes.clear();
        if (errors.length) throw new AggregateError(errors, 'Failed to stop blueprint startup effects.');
    };
}
