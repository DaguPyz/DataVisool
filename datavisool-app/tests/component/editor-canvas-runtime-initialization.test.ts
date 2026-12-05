/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {startCanvasContextMenuFixture} from './support/contextMenuFixture.ts';
import {createEditorHistoryFixture} from './support/editorHistoryFixture.ts';

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {PluginContext} from '@datavisool/sdk/plugin';
import type {Visloom} from '@/visloom/index.ts';
import {createEditorCanvasRuntime} from '@/plugins/editor-canvas/editorCanvasRuntime.tsx';
import {createCanvasShortcutInput} from '@/plugins/editor-canvas/shortcutInput.ts';

describe('editor canvas runtime initialization cleanup', () => {
    let menuRuntime: Visloom | undefined;
    beforeEach(async () => { menuRuntime = await startCanvasContextMenuFixture(); });
    afterEach(() => menuRuntime?.stop());

    it('withdraws partial event, menu and toolbar registrations after failure so initialization can retry', () => {
        const activeToolbars = new Set<number>();
        const activeListeners = new Set<number>();
        const activeMenuItems = new Set<string>();
        let registrationId = 0;
        let listenerCalls = 0;
        let failAtListenerCall = 2;
        let toolbarCalls = 0;
        let failAtToolbarCall = -1;
        const registerButton = vi.fn(() => {
            toolbarCalls += 1;
            if (toolbarCalls === failAtToolbarCall) throw new Error('toolbar registration failed');
            const id = ++registrationId;
            activeToolbars.add(id);
            return vi.fn(() => { activeToolbars.delete(id); });
        });
        const toolbar = {registerButton};
        const services = {
            editorHistory: createEditorHistoryFixture(),
            editorProjectActions: {
                registerProjectMenuItem(item: {id: string}) {
                    activeMenuItems.add(item.id);
                    return () => { activeMenuItems.delete(item.id); };
                },
            },
            globalMessage: {},
        };
        const context = {
            get: (service: keyof typeof services) => services[service],
            onRuntimeService: (_key: string, connect: (service: typeof toolbar) => () => void) => connect(toolbar),
            on: vi.fn(() => {
                listenerCalls += 1;
                if (listenerCalls === failAtListenerCall) throw new Error('event registration failed');
                const id = ++registrationId;
                activeListeners.add(id);
                return vi.fn(() => { activeListeners.delete(id); });
            }),
            emit: vi.fn().mockResolvedValue(undefined),
        } as unknown as PluginContext;
        const shortcutInput = createCanvasShortcutInput();
        const readSelectionMenuItems = () => [];
        const source = {
            isActive: () => true,
            isActiveWithExactModifiers: () => true,
            subscribePressedState: () => vi.fn(),
        };
        const unregisterInput = shortcutInput.register(source);

        expect(() => createEditorCanvasRuntime(context, shortcutInput, readSelectionMenuItems)).toThrow('event registration failed');
        expect(activeToolbars.size).toBe(0);
        expect(activeListeners.size).toBe(0);
        expect(activeMenuItems.size).toBe(0);
        expect(shortcutInput.query.isActive('designer.history.undo', {} as KeyboardEvent)).toBe(true);

        failAtListenerCall = -1;
        failAtToolbarCall = 3;
        expect(() => createEditorCanvasRuntime(context, shortcutInput, readSelectionMenuItems)).toThrow('toolbar registration failed');
        expect(activeToolbars.size).toBe(0);
        expect(activeListeners.size).toBe(0);
        expect(activeMenuItems.size).toBe(0);
        expect(shortcutInput.query.isActive('designer.history.undo', {} as KeyboardEvent)).toBe(true);

        failAtToolbarCall = -1;
        const runtime = createEditorCanvasRuntime(context, shortcutInput, readSelectionMenuItems);
        expect(registerButton).toHaveBeenCalledTimes(10);
        expect(activeToolbars.size).toBe(7);
        expect(activeListeners.size).toBe(2);
        expect([...activeMenuItems]).toEqual(['canvas-create-loop']);

        runtime.dispose();
        expect(activeToolbars.size).toBe(0);
        expect(activeListeners.size).toBe(0);
        expect(activeMenuItems.size).toBe(0);
        unregisterInput();
        shortcutInput.dispose();
    });
});
