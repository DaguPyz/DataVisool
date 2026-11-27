/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {describe, expect, it, vi} from 'vitest';
import type {DesignerEditingScene} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {createCanvasLayerEditing} from '@/plugins/editor-canvas/layer-editing.ts';
import {createCanvasRepairService} from '@/plugins/editor-canvas-repair/canvasRepair.ts';

const makeScene = (id: string, identity: object = {}) => ({
    identity,
    version: 7,
    name: id,
    isActive: () => true,
    layers: {
        read: () => ({
            sceneIdentity: identity,
            sceneVersion: 7,
            canvas: {width: 800, height: 600},
            layerHeader: id,
            layerTail: id,
            layers: {[id]: {id, type: 'BaseText', name: id}},
            configs: {},
        }),
    },
}) as unknown as DesignerEditingScene;

describe('canvas repair service scene lifecycle', () => {
    it('rejects a same-version scene switch and blocks edits while paused', () => {
        const originalScene = makeScene('old-layer');
        const nextScene = makeScene('new-layer');
        let activeScene: DesignerEditingScene | undefined = originalScene;
        let canEdit = true;
        const recordStructureChange = vi.fn(() => true);
        const select = vi.fn();
        const deleteLayersByIds = vi.fn(() => true);
        const editing = createCanvasLayerEditing({
            scene: originalScene,
            readScene: () => activeScene,
            canEdit: () => canEdit,
            select,
            deleteLayers: deleteLayersByIds,
            recordStructureChange,
            focus: vi.fn(),
        });
        const service = createCanvasRepairService(editing, () => true, () => true);

        expect(service.readRepairLayer(7, 'old-layer')).toMatchObject({id: 'old-layer'});
        activeScene = nextScene;
        expect(service.readRepairLayer(7, 'old-layer')).toBeUndefined();
        expect(service.locateRepairLayer(7, 'new-layer')).toBe(false);
        expect(select).not.toHaveBeenCalled();

        activeScene = originalScene;
        canEdit = false;
        expect(service.readRepairLayer(7, 'old-layer')).toMatchObject({id: 'old-layer'});
        expect(service.locateRepairLayer(7, 'old-layer')).toBe(false);
        expect(service.deleteRepairOrphans(7, ['old-layer'])).toBe(false);
        expect(service.prependRepairOrphans(7, ['old-layer'])).toBe(false);
        expect(service.repairTailPointer(7)).toBe(false);
        expect(deleteLayersByIds).not.toHaveBeenCalled();
        expect(recordStructureChange).not.toHaveBeenCalled();
    });

    it('rejects snapshots without an explicit scene identity token', () => {
        const scene = makeScene('layer-a');
        const snapshotWithoutIdentity = {
            ...scene,
            layers: {read: () => ({sceneVersion: 7, layers: {['layer-a']: {id: 'layer-a'}}})},
        } as unknown as DesignerEditingScene;
        const editing = createCanvasLayerEditing({
            scene: snapshotWithoutIdentity,
            readScene: () => snapshotWithoutIdentity,
            canEdit: () => true,
            select: vi.fn(),
            deleteLayers: vi.fn(() => true),
            recordStructureChange: vi.fn(() => true),
            focus: vi.fn(),
        });
        const service = createCanvasRepairService(editing, () => true, () => true);

        expect(service.readRepairLayer(7, 'layer-a')).toBeUndefined();
    });
});
