/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {describe, expect, it, vi} from 'vitest';
import {EditorCanvasActivationState} from '@/plugins/editor-canvas/state/EditorCanvasActivationState.ts';
import {createContextMenuScope, createMenuCoordinator} from '@/plugins/context-menu/menuCoordinator.ts';
import {ViewportStore} from '@/plugins/editor-canvas/viewport/ViewportStore.ts';
import HistoryOperator from '@/plugins/editor-canvas/history/HistoryOperator.ts';
import AbstractRollback from '@/plugins/editor-canvas/history/core/AbstractRollback.ts';
import type {IHistoryRecord} from '@/plugins/editor-canvas/history/OperateType.ts';
import type {DesignerEditingScene} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {EventOperateStore} from '@/plugins/editor-canvas/state/EventOperateStore.ts';
import {createEditorCanvasStateFixture} from './support/editorCanvasStateFixture.ts';

class DeferredSelectionRollback extends AbstractRollback {
    constructor(eventOperateStore: EventOperateStore) { super(eventOperateStore); }
    undo(_record: IHistoryRecord): void {}
    redo(_record: IHistoryRecord): void {}
    defer(scene: DesignerEditingScene, callback: () => void) {
        this.afterScene(scene, callback);
    }
}

describe('editor canvas pause lifecycle', () => {
    it('blocks writes during pause, keeps the current viewport, and resumes the same activation', () => {
        const lifecycle = new EditorCanvasActivationState();
        const canEdit = () => lifecycle.canEdit(() => true);
        const viewport = new ViewportStore(canEdit);
        const coordinator = createMenuCoordinator();
        const contextMenu = createContextMenuScope(coordinator, canEdit);
        const history = new HistoryOperator(() => [], () => undefined, canEdit);
        const applyLegacy = vi.fn();
        const requestMenu = () => {
            const open = () => { coordinator.activate({scope: contextMenu, close: vi.fn()}); };
            if (!contextMenu.deferPointerOpen(open)) open();
        };

        viewport.setCamera({translationX: 48, translationY: 24, scale: 1.5});
        requestMenu();
        expect(contextMenu.isOpen()).toBe(true);

        lifecycle.pause();
        viewport.pause();
        contextMenu.reset();
        viewport.setCamera({translationX: 100, translationY: 100, scale: 2});
        requestMenu();
        history.put({actions: []});

        expect(viewport.camera).toEqual({translationX: 48, translationY: 24, scale: 1.5});
        expect(contextMenu.isOpen()).toBe(false);
        expect(history.undo(applyLegacy)).toBe(false);
        expect(applyLegacy).not.toHaveBeenCalled();

        lifecycle.resume();
        expect(canEdit()).toBe(true);
        expect(viewport.camera).toEqual({translationX: 48, translationY: 24, scale: 1.5});
        requestMenu();
        expect(contextMenu.isOpen()).toBe(true);
        history.put({actions: []});
        expect(history.undo(applyLegacy)).toBe(true);
        expect(applyLegacy).toHaveBeenCalledOnce();

        lifecycle.deactivate();
        lifecycle.resume();
        viewport.setCamera({translationX: 0, translationY: 0, scale: 1});
        expect(canEdit()).toBe(false);
        expect(viewport.camera).toEqual({translationX: 48, translationY: 24, scale: 1.5});
    });

    it('drops a deferred history selection when the owning scene changes', async () => {
        const fixture = createEditorCanvasStateFixture();
        const rollback = new DeferredSelectionRollback(fixture.eventOperateStore);
        const capturedScene = fixture.eventOperateStore.captureScene()!;
        const delayedWrite = vi.fn();

        rollback.defer(capturedScene, delayedWrite);
        fixture.setScene({identity: {}, version: capturedScene.version, isActive: () => true});
        await Promise.resolve();

        expect(delayedWrite).not.toHaveBeenCalled();
    });
});
