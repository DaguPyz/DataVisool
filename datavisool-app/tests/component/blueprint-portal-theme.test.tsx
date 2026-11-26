/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {createRef} from 'react';
import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createContextMenuScope, createMenuCoordinator} from '@/plugins/context-menu/menuCoordinator.ts';
import {useBPPortalTheme} from '@/plugins/editor-blueprint-layout/useBPPortalTheme.ts';

const flushMutations = () => act(async () => { await Promise.resolve(); });

describe('blueprint body portal ownership', () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    it('themes only owned selectors and hides their popup with the still-mounted panel', async () => {
        const root = document.createElement('div');
        const panel = document.createElement('section');
        const trigger = document.createElement('button');
        trigger.setAttribute('aria-controls', 'bp-select-options');
        panel.appendChild(trigger);
        root.appendChild(panel);
        document.body.appendChild(root);
        const rootRef = createRef<HTMLElement>();
        Object.assign(rootRef, {current: root});
        const {unmount} = renderHook(() => useBPPortalTheme(rootRef, vi.fn()));

        const ownedPopup = document.createElement('div');
        ownedPopup.className = 'datavisool-select-panel';
        ownedPopup.innerHTML = '<div id="bp-select-options"></div>';
        const otherPopup = document.createElement('div');
        otherPopup.className = 'datavisool-select-panel';
        document.body.append(ownedPopup, otherPopup);
        await flushMutations();
        expect(ownedPopup).toHaveClass('bp-workspace-popup');
        expect(ownedPopup).toHaveAttribute('data-bp-ui');
        expect(otherPopup).not.toHaveClass('bp-workspace-popup');

        panel.setAttribute('aria-hidden', 'true');
        await flushMutations();
        expect(ownedPopup.hidden).toBe(true);
        panel.setAttribute('aria-hidden', 'false');
        await flushMutations();
        expect(ownedPopup.hidden).toBe(false);

        unmount();
        expect(ownedPopup).not.toHaveClass('bp-workspace-popup');
        expect(ownedPopup).not.toHaveAttribute('data-bp-ui');
        panel.setAttribute('aria-hidden', 'true');
        await flushMutations();
        expect(ownedPopup.hidden).toBe(false);
    });

    it('dismisses a stale context menu when a modal opens above the blueprint', async () => {
        const root = document.createElement('div');
        document.body.appendChild(root);
        const coordinator = createMenuCoordinator();
        const contextMenu = createContextMenuScope(coordinator);
        const {unmount} = renderHook(() => useBPPortalTheme({current: root}, contextMenu.close));
        act(() => { coordinator.activate({scope: contextMenu, close: vi.fn()}); });
        expect(contextMenu.isOpen()).toBe(true);
        const modal = document.createElement('div');
        modal.className = 'datavisool-global-modal-card';
        document.body.appendChild(modal);
        await flushMutations();
        expect(contextMenu.isOpen()).toBe(false);
        unmount();
    });
});
