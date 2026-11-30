/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IdGenerate, ObjectUtil} from '@datavisool/sdk';
import type {DesignerSceneLayerSnapshot} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {CanvasContentUpdateMode, ICanvasContentUpdatePayload, ICanvasContentUpdateResult, ILayerItem} from '@datavisool/sdk/types';
import {cloneDeep, isPlainObject} from 'lodash';
import {normalizeLayerTransform} from '@/util/LayerTransformUtil.ts';

export type CanvasLayerModel = Omit<DesignerSceneLayerSnapshot, 'sceneIdentity' | 'sceneVersion'>;

interface CanvasContentUpdate {
    readonly model: CanvasLayerModel;
    readonly result: ICanvasContentUpdateResult;
}

const patchableLayerFields = ['width', 'height', 'x', 'y', 'rotate', 'hide', 'lock'] as const;

function readId(value: unknown): string | undefined {
    return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function patchContent(current: CanvasLayerModel, payloads: readonly ICanvasContentUpdatePayload[]): CanvasContentUpdate {
    const layers = {...current.layers};
    const configs = {...current.configs};
    const layerIds = new Set<string>();
    const idMap = new Map<string, string>();

    for (const payload of payloads) {
        const layer = payload?.layer;
        const config = isPlainObject(payload?.config) ? payload.config : undefined;
        if (!layer && !config) continue;
        const layerId = readId(layer?.id);
        const configId = readId(config?.base?.id);
        const id = [layerId, configId].find(candidate => candidate !== undefined && Object.hasOwn(layers, candidate));
        if (!id) {
            console.warn('[CanvasContentUpdater] patch 模式未找到可更新的图层 id，已跳过该条 payload。');
            continue;
        }

        if (layer) {
            const patchedLayer = {...layers[id]};
            for (const field of patchableLayerFields) {
                if (layer[field] !== undefined) Object.assign(patchedLayer, {[field]: layer[field]});
            }
            if (layer.transform != null) {
                patchedLayer.transform = normalizeLayerTransform({...patchedLayer.transform, ...layer.transform});
            }
            layers[id] = patchedLayer;
        }
        if (config) {
            const patchedConfig = ObjectUtil.merge(isPlainObject(configs[id]) ? cloneDeep(configs[id]) : {}, cloneDeep(config));
            patchedConfig.base = {...(isPlainObject(patchedConfig.base) ? patchedConfig.base : {}), id};
            configs[id] = patchedConfig;
        }
        layerIds.add(id);
        if (layerId) idMap.set(layerId, id);
        if (configId) idMap.set(configId, id);
    }

    return {
        model: {...current, layers, configs},
        result: {layerIds: [...layerIds], idMap: Object.fromEntries(idMap), removedLayerIds: []},
    };
}

export function planCanvasContentUpdate(
    current: CanvasLayerModel,
    payloads: readonly ICanvasContentUpdatePayload[],
    mode: CanvasContentUpdateMode,
): CanvasContentUpdate | undefined {
    if (mode === 'patch') return patchContent(current, payloads);

    const batchLayers: Record<string, ILayerItem> = {};
    const batchConfigs: Record<string, unknown> = {};
    const idMap = new Map<string, string>();
    const layerIds: string[] = [];
    payloads.forEach((payload, index) => {
        if (!payload?.layer) return;

        const rawKey = readId(payload.layer.id) ?? String(index);
        let key = rawKey;
        for (let suffix = 1; idMap.has(key); suffix++) key = `${rawKey}_${suffix}`;
        if (key !== rawKey) {
            console.warn(`[CanvasContentUpdater] 检测到重复的批次内引用键 "${rawKey}"，已自动重命名为 "${key}"。`);
        }
        let id = IdGenerate.generateId();
        while (Object.hasOwn(current.layers, id) || Object.hasOwn(batchLayers, id)) id = IdGenerate.generateId();
        layerIds.push(id);
        idMap.set(key, id);

        const layer = cloneDeep(payload.layer);
        Object.assign(layer, {
            id, order: index + 1, prev: undefined, next: undefined,
            childHeader: undefined, childTail: undefined, children: undefined,
        });
        batchLayers[id] = layer;
        const config = isPlainObject(payload.config) ? cloneDeep(payload.config) : {};
        const base = isPlainObject(config.base) ? config.base : {};
        batchConfigs[id] = {
            ...config,
            base: {...base, id, type: base.type ?? layer.type ?? '', name: base.name ?? layer.name ?? layer.type ?? ''},
        };
    });
    if (payloads.length && !layerIds.length) return;

    const siblingsByParent = new Map<string | undefined, string[]>();
    for (const id of layerIds) {
        const layer = batchLayers[id];
        const pid = layer.pid ? idMap.get(layer.pid) : undefined;
        if (layer.pid && !pid) {
            console.warn(`[CanvasContentUpdater] 图层 ${layer.name ?? id} 的 pid="${layer.pid}" 无法在当前批次中解析，已按根节点处理。`);
        }
        layer.pid = pid;
        const siblings = siblingsByParent.get(pid) ?? [];
        siblings.push(id);
        siblingsByParent.set(pid, siblings);
    }

    const roots = siblingsByParent.get(undefined) ?? [];
    // A parent cycle has no path from a root, so it would hide those layers.
    const reachable = [...roots];
    for (const id of reachable) {
        for (const child of siblingsByParent.get(id) ?? []) reachable.push(child);
    }
    if (reachable.length !== layerIds.length) return;

    for (const [pid, siblings] of siblingsByParent) {
        siblings.forEach((id, index) => {
            batchLayers[id].prev = siblings[index - 1];
            batchLayers[id].next = siblings[index + 1];
        });
        if (pid) {
            batchLayers[pid].childHeader = siblings[0];
            batchLayers[pid].childTail = siblings.at(-1);
        }
    }

    const head = roots[0];
    const tail = roots.at(-1);
    const append = mode === 'append';
    const result = {
        layerIds, idMap: Object.fromEntries(idMap), removedLayerIds: append ? [] : Object.keys(current.layers),
    };
    if (append && (!head || !tail)) return {model: current, result};

    const layers = append ? {...current.layers, ...batchLayers} : batchLayers;
    const oldHead = current.layerHeader;
    if (append && oldHead && tail) {
        if (!Object.hasOwn(current.layers, oldHead)) return;
        layers[tail] = {...layers[tail], next: oldHead};
        layers[oldHead] = {...layers[oldHead], prev: tail};
    }
    return {
        model: {
            canvas: current.canvas, layers, configs: append ? {...current.configs, ...batchConfigs} : batchConfigs,
            layerHeader: head, layerTail: append && oldHead ? current.layerTail : tail,
        },
        result,
    };
}
