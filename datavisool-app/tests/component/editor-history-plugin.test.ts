/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, vi} from 'vitest';
import {PluginStopCancelledError, type Plugin} from '@datavisool/sdk/plugin';
import {createEditorHistoryPlugin} from '@/plugins/editor-history/editorHistoryPlugin.ts';
import HistoryOperator from '@/plugins/editor-history/HistoryOperator.ts';
import {Visloom} from '@/visloom/index.ts';

test('uses one history for registered operations and preserves it on stop cancellation', async ({onTestFinished}) => {
    const runtime = new Visloom();
    const cancelled = new PluginStopCancelledError();
    const canvas = {undo: vi.fn(() => true), redo: vi.fn(() => true)};
    const blueprint = {undo: vi.fn(() => true), redo: vi.fn(() => true)};
    let vetoStop = true;
    const fixture: Plugin = {
        id: 'fixture-history-consumer', version: '1.0.0', requires: ['editorHistory'], provides: [],
        activate(context) {
            const {editorHistory} = context;
            context.onDispose(editorHistory.register('fixture.canvas.move', canvas));
            context.onDispose(editorHistory.register('fixture.blueprint.connect', blueprint));
            context.onStop({prepare() {
                if (vetoStop) {
                    expect(editorHistory.undo()).toBe(false);
                    throw cancelled;
                }
            }});
        },
    };
    await runtime.start([fixture, createEditorHistoryPlugin()]);
    onTestFinished(async () => { vetoStop = false; await runtime.stop(); });
    const history = runtime.get('editorHistory');
    const movement = {layer: 'text', before: 0, after: 100};
    const connection = {line: 'edge'};
    expect(history.recordChange('fixture.canvas.move', movement)).toBe(true);
    expect(history.recordChange('fixture.blueprint.connect', connection)).toBe(true);
    expect(canvas.undo).not.toHaveBeenCalled();
    expect(blueprint.undo).not.toHaveBeenCalled();

    await expect(runtime.stop()).rejects.toBe(cancelled);
    expect(blueprint.undo).not.toHaveBeenCalled();
    expect(history.undo()).toBe(true);
    expect(blueprint.undo).toHaveBeenCalledWith(connection);
    expect(canvas.undo).not.toHaveBeenCalled();
    expect(history.undo()).toBe(true);
    expect(canvas.undo).toHaveBeenCalledWith(movement);
    expect(history.redo()).toBe(true);
    expect(canvas.redo).toHaveBeenCalledWith(movement);
    expect(history.redo()).toBe(true);
    expect(blueprint.redo).toHaveBeenCalledWith(connection);
});

test('looks up handlers at execution and keeps the position while an operation is unregistered', async () => {
    const runtime = new Visloom();
    await runtime.start([createEditorHistoryPlugin()]);
    try {
        const history = runtime.get('editorHistory');
        const id = 'fixture.operation';
        const undo = vi.fn(() => true);
        const handlers = {undo, redo: () => true};
        expect(history.recordChange(id, {value: 1})).toBe(false);
        const unregister = history.register(id, handlers);
        expect(() => history.register(id, handlers)).toThrow('operation already registered');
        const entry = {value: 2};
        expect(history.recordChange(id, entry)).toBe(true);
        unregister();
        expect(history.undo()).toBe(false);
        expect(undo).not.toHaveBeenCalled();

        const replacementUndo = vi.fn(() => true);
        const replacement = {undo: replacementUndo, redo: () => true};
        const unregisterReplacement = history.register(id, replacement);
        unregister();
        expect(history.undo()).toBe(true);
        expect(replacementUndo).toHaveBeenCalledWith(entry);
        expect(undo).not.toHaveBeenCalled();
        unregisterReplacement();
        history.register(id, replacement);
        unregisterReplacement();
        expect(history.redo()).toBe(true);
        history.reset();
        expect(history.undo()).toBe(false);
        expect(history.recordChange(id, entry)).toBe(true);
    } finally {
        await runtime.stop();
    }
});

test('retains the position when execution fails and discards the redo branch at the 100-entry limit', () => {
    const history = new HistoryOperator();
    const undone: number[] = [];
    let canUndo = false;
    history.register<number>('fixture.edit', {
        undo(value) {
            if (!canUndo) return false;
            undone.push(value);
            return true;
        },
        redo: () => true,
    });
    for (let index = 1; index <= 100; index++) expect(history.recordChange('fixture.edit', index)).toBe(true);
    expect(history.undo()).toBe(false);
    canUndo = true;
    expect(history.undo()).toBe(true);
    expect(undone).toEqual([100]);
    expect(history.undo()).toBe(true);
    expect(history.redo()).toBe(true);
    for (const index of [101, 102]) expect(history.recordChange('fixture.edit', index)).toBe(true);
    expect(history.redo()).toBe(false);
    undone.length = 0;
    while (history.undo()) { /* Drain the capped history. */ }
    expect(undone.slice(0, 4)).toEqual([102, 101, 99, 98]);
    expect(undone.at(-1)).toBe(2);
    expect(undone).toHaveLength(100);
});
