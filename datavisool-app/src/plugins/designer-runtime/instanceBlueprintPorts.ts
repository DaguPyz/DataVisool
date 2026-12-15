/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {cloneDeep, isEqual} from 'lodash';
import type {DesignerSceneBlueprints} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import type {DesignerSceneLayerSnapshot} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {AnchorPointType, type NodeInfoType} from '@datavisool/sdk/types';
import type DesignerManager from './internal/designer/manager/DesignerManager.ts';

export function readLayerPorts(manager: DesignerManager, type: string, id: string, config: unknown) {
    const registry = manager.runtimeContext.registry;
    const definition = registry.definitions[type];
    const extra = config ? registry.readReactDefinition?.(type)?.behavior.blueprint?.ports(config) : undefined;
    const actions = definition.getActionList();
    const events = definition.getEventList();
    return {
        input: [...actions, ...(extra ? extra.actions : [])].map(item => ({
            id: `${id}:${item.id}:${AnchorPointType.INPUT}`, name: item.name, type: AnchorPointType.INPUT,
        })),
        output: [...events, ...(extra ? extra.events : [])].map(item => ({
            id: `${id}:${item.id}:${AnchorPointType.OUTPUT}`, name: item.name, type: AnchorPointType.OUTPUT,
        })),
    };
}

/** Update saved nodes in the same history operation as their layer. Preserve unrelated legacy indexes. */
export function syncLayerPorts(manager: DesignerManager, blueprints: DesignerSceneBlueprints, ids: readonly string[],
                               before: DesignerSceneLayerSnapshot, after: DesignerSceneLayerSnapshot) {
    const changes = new Map<string, ReturnType<typeof readLayerPorts>>();
    for (const id of ids) {
        const type = after.layers[id]?.type;
        if (!type || before.layers[id]?.type !== type || !manager.runtimeContext?.registry.readReactDefinition?.(type)?.behavior.blueprint)
            continue;
        const next = readLayerPorts(manager, type, id, after.configs[id]);
        if (!isEqual(next, readLayerPorts(manager, type, id, before.configs[id]))) changes.set(id, next);
    }
    if (!changes.size) return;
    const snapshot = blueprints.read();
    if (!snapshot) return;
    const pages = cloneDeep([...snapshot.pages]);
    for (const page of pages) {
        const removed = new Set<string>();
        for (const [id, ports] of changes) {
            const node: NodeInfoType | undefined = page.bpNodeConfigMap[id];
            if (!node || page.bpNodeLayoutMap[id]?.type !== 'BPLayerNode') continue;
            const keep = new Set([...ports.input, ...ports.output].map(item => item.id));
            for (const port of [...node.input ?? [], ...node.output ?? []])
                if (port.id && !keep.has(port.id)) removed.add(port.id);
            Object.assign(node, ports);
        }
        if (!removed.size) continue;
        const deletedLines = new Set<string>();
        for (const [id, line] of Object.entries(page.bpLines)) {
            if (removed.has(line.startAnchorId ?? '') || removed.has(line.endAnchorId ?? '')) {
                delete page.bpLines[id];
                deletedLines.add(id);
            }
        }
        for (const [index, deleted] of [[page.bpAPMap, removed], [page.bpAPLineMap, deletedLines]] as const) {
            for (const [id, values] of Object.entries(index)) {
                if (removed.has(id)) delete index[id];
                else if (values.some(value => deleted.has(value))) {
                    index[id] = values.filter(value => !deleted.has(value));
                    if (!index[id].length) delete index[id];
                }
            }
        }
    }
    if (isEqual(pages, snapshot.pages)) return;
    const change = blueprints.write(pages, snapshot);
    if (!change) throw new Error('蓝图已变化，无法同步组件接口。');
    return change;
}
