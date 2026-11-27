/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {cloneDeep} from 'lodash';
import type {EditorCanvasLayerEditing} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {CanvasRepairAnalysis, EditorCanvasRepairService} from '@datavisool/sdk/plugin/contracts/editorCanvasRepair';
import type {DesignerSceneLayerSnapshot} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {ILayerItem} from '@datavisool/sdk/types';
import LayerRepairUtil from './LayerRepairUtil.ts';

const scan = ({layers, layerHeader, layerTail}: DesignerSceneLayerSnapshot) =>
    LayerRepairUtil.scanCanvasRepairAnalysis({layerConfigs: layers, layerHeader, layerTail});

function findOrphans(analysis: CanvasRepairAnalysis, requestedIds: readonly string[]) {
    const ids = new Set(requestedIds.length > 0 ? requestedIds : analysis.orphanIds);
    return analysis.orphanIds.filter(id => ids.has(id));
}

export function createCanvasRepairService(
    editing: EditorCanvasLayerEditing,
    isActive: () => boolean,
    isAccepting: () => boolean,
): EditorCanvasRepairService {
    const read = (version: number) => isActive() && version === editing.sceneVersion ? editing.readSnapshot() : undefined;
    const canWrite = () => isAccepting() && editing.canEdit();

    return {
        readRepairAnalysis(version) {
            const snapshot = read(version);
            return snapshot ? cloneDeep(scan(snapshot)) : undefined;
        },
        readRepairLayer(version, layerId) {
            const layer = read(version)?.layers[layerId];
            return layer ? cloneDeep(layer) : undefined;
        },
        locateRepairLayer(version, layerId) {
            return canWrite() && Boolean(read(version)?.layers[layerId])
                && editing.select([layerId], 'layer-list', {kind: 'inspect', id: layerId});
        },
        deleteRepairOrphans(version, layerIds) {
            const snapshot = canWrite() ? read(version) : undefined;
            if (!snapshot) return false;
            const ids = findOrphans(scan(snapshot), layerIds);
            return ids.length > 0 && editing.deleteLayers(ids);
        },
        prependRepairOrphans(version, layerIds) {
            const snapshot = canWrite() ? read(version) : undefined;
            if (!snapshot) return false;
            const analysis = scan(snapshot);
            const ids = findOrphans(analysis, layerIds);
            const orphans: Record<string, ILayerItem> = Object.fromEntries(ids.map(id => [id, {...snapshot.layers[id]}]));
            const {head, tail} = LayerRepairUtil.rebuildLinkedListByOrder(orphans);
            if (!head || !tail) return false;

            const headerId = snapshot.layerHeader;
            const header = headerId ? snapshot.layers[headerId] : undefined;
            if (headerId && header) orphans[tail].next = headerId;
            const links = Object.entries(orphans).map(([id, {prev, next}]) => ({id, prev, next}));
            if (headerId && header) links.push({id: headerId, prev: tail, next: header.next});
            if (!editing.updateLayerLinks(snapshot, {layerHeader: head, layerTail: analysis.renderTailId ?? tail, links})) return false;

            editing.select(ids);
            editing.focus();
            return true;
        },
        repairTailPointer(version) {
            const snapshot = canWrite() ? read(version) : undefined;
            if (!snapshot) return false;
            const {layerHeader, layerTail, renderTailId} = scan(snapshot);
            if (!renderTailId || layerTail === renderTailId
                || !editing.updateLayerLinks(snapshot, {layerHeader, layerTail: renderTailId})) return false;
            editing.focus();
            return true;
        },
    };
}
