/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {EditorHistoryService} from '@datavisool/sdk/plugin/contracts/editorHistory';
import type {DesignerSceneChangeStep, DesignerSceneChangeTarget} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import {blueprintHistoryOperations} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {DesignerEditingScene} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {OperateType} from './OperateType.ts';

export const canvasHistoryOperations = {
    edit: 'canvas.layer.edit',
    rename: 'canvas.layer.rename',
    updateText: 'canvas.layer.text.update',
} as const;

export const canvasOperationIds: Record<OperateType, string> = {
    [OperateType.DRAG]: 'canvas.layer.move',
    [OperateType.RESIZE]: 'canvas.layer.resize',
    [OperateType.ADD]: 'canvas.layer.add',
    [OperateType.DEL]: 'canvas.layer.remove',
    [OperateType.UPD_STYLE]: 'canvas.layer.style.update',
    [OperateType.HIDE]: 'canvas.layer.visibility.update',
    [OperateType.ORDER]: 'canvas.layer.order.update',
    [OperateType.LOCK]: 'canvas.layer.lock.update',
    [OperateType.UPDATE_LAYER]: 'canvas.layer.structure.update',
    [OperateType.ROTATE]: 'canvas.layer.rotate',
    [OperateType.TRANSFORM]: 'canvas.layer.transform',
};

/** Register with the canvas runtime, which outlives the blueprint overlay. */
export function registerSceneHistory(
    history: Pick<EditorHistoryService, 'register'>,
    readEditableScene: () => DesignerEditingScene | undefined,
): () => void {
    const apply = (steps: readonly DesignerSceneChangeStep[], target: DesignerSceneChangeTarget) => {
        const scene = readEditableScene();
        return Boolean(scene?.isActive() && Array.isArray(steps) && scene.applyChanges(steps, target));
    };
    const handlers = {
        undo: (steps: readonly DesignerSceneChangeStep[]) => apply(steps, 'before'),
        redo: (steps: readonly DesignerSceneChangeStep[]) => apply(steps, 'after'),
    };
    const ids = [...Object.values(canvasHistoryOperations), ...Object.values(canvasOperationIds), ...Object.values(blueprintHistoryOperations)];
    const unregister: Array<() => void> = [];
    try {
        for (const id of ids) unregister.push(history.register(id, handlers));
    } catch (error) {
        unregister.reverse().forEach(cleanup => cleanup());
        throw error;
    }
    return () => unregister.forEach(cleanup => cleanup());
}
