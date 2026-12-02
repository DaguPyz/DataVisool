/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ILayerItem} from '../../types.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export type CanvasRepairIssueType =
    | 'missing-header'
    | 'missing-tail'
    | 'missing-layer'
    | 'cycle'
    | 'duplicate-layer'
    | 'tail-mismatch';

export interface CanvasRepairIssue {
    readonly type: CanvasRepairIssueType;
    readonly message: string;
    readonly layerId?: string;
    readonly relatedId?: string;
}

export interface CanvasRepairAnalysis {
    readonly layerCount: number;
    readonly layerHeader?: string;
    readonly layerTail?: string;
    readonly reachableCount: number;
    readonly reachableIds: readonly string[];
    readonly renderTailId?: string;
    readonly orphanCount: number;
    readonly orphanIds: readonly string[];
    readonly orphanLayers: readonly ILayerItem[];
    readonly issues: readonly CanvasRepairIssue[];
}

export interface EditorCanvasRepairService {
    readRepairAnalysis(sceneVersion: number): CanvasRepairAnalysis | undefined;
    readRepairLayer(sceneVersion: number, layerId: string): ILayerItem | undefined;
    locateRepairLayer(sceneVersion: number, layerId: string): boolean;
    deleteRepairOrphans(sceneVersion: number, layerIds: readonly string[]): boolean;
    prependRepairOrphans(sceneVersion: number, layerIds: readonly string[]): boolean;
    repairTailPointer(sceneVersion: number): boolean;
}

export interface EditorCanvasRepairFeature {
    prepare(): Promise<EditorCanvasRepairService>;
}

export const editorCanvasRepairKey = createServiceKey<EditorCanvasRepairFeature>('editorCanvasRepair');

declare module '../../plugin.js' {
    interface PluginServices {
        editorCanvasRepair: ServiceType<typeof editorCanvasRepairKey>;
    }
}
