/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {EditorCanvasLayerEditing} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {SceneModelChange} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import type {DesignerEditingScene, DesignerSceneLayerSnapshot} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {isEqual} from 'lodash';
import {planCanvasContentUpdate, type CanvasLayerModel} from './canvas-content.ts';
import {isSceneModelChangeForScene, recordSceneModelChange, rollbackUnrecordedSceneModelChange} from './state/SceneModelChangeGuard.ts';

interface CanvasLayerEditingOptions {
    readonly scene: DesignerEditingScene;
    readScene(): DesignerEditingScene | undefined;
    canEdit(): boolean;
    select(...args: Parameters<EditorCanvasLayerEditing['select']>): void;
    deleteLayers(ids: string[]): boolean;
    recordStructureChange(change: SceneModelChange): boolean;
    focus(): void;
}

export function createCanvasLayerEditing(options: CanvasLayerEditingOptions): EditorCanvasLayerEditing {
    const {scene, readScene} = options;
    const {identity, version} = scene;
    const isCurrent = () => readScene() === scene && Boolean(identity) && scene.identity === identity
        && scene.version === version && scene.isActive();
    const canEdit = () => isCurrent() && options.canEdit();
    const readSnapshot = () => {
        const snapshot = isCurrent() ? scene.layers.read() : undefined;
        return snapshot?.sceneIdentity === identity && snapshot?.sceneVersion === version ? snapshot : undefined;
    };
    const commit = (expected: DesignerSceneLayerSnapshot, next: CanvasLayerModel) => {
        if (!canEdit()) return false;
        const change = scene.layers.replace(expected, next);
        if (!change) return false;
        if (!canEdit() || !isSceneModelChangeForScene(scene, change)) {
            rollbackUnrecordedSceneModelChange(change);
            return false;
        }
        return recordSceneModelChange(change, options.recordStructureChange);
    };

    return {
        sceneVersion: version,
        readSnapshot,
        canEdit,
        select(ids, source, interaction) {
            if (!canEdit()) return false;
            options.select(ids, source, interaction);
            return isCurrent();
        },
        deleteLayers(ids) {
            return canEdit() && options.deleteLayers([...ids]) && isCurrent();
        },
        updateCanvasContent(payloads, mode = 'replace') {
            if (!canEdit() || !Array.isArray(payloads)
                || (mode !== 'replace' && mode !== 'append' && mode !== 'patch')) return;
            const expected = readSnapshot();
            if (!expected) return;
            const {sceneIdentity: _identity, sceneVersion: _version, ...current} = expected;
            const update = planCanvasContentUpdate(current, payloads, mode);
            if (!update || !canEdit()) return;
            if (isEqual(current, update.model) || commit(expected, update.model)) return update.result;
        },
        updateLayerLinks(expected, {layerHeader, layerTail, links = []}) {
            if (!canEdit() || expected.sceneIdentity !== identity || expected.sceneVersion !== version) return false;
            const layers = {...expected.layers};
            for (const {id, prev, next} of links) {
                if (!Object.hasOwn(layers, id)) return false;
                layers[id] = {...layers[id], prev, next};
            }
            return commit(expected, {layerHeader, layerTail, layers, configs: expected.configs, canvas: expected.canvas});
        },
        focus() { if (canEdit()) options.focus(); },
    };
}
