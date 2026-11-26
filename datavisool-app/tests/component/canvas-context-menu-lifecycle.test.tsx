/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import type {ReactElement} from 'react';
import {createContextMenuFixture, startCanvasContextMenuFixture} from './support/contextMenuFixture.ts';
import {getContext, type Visloom} from '@/visloom/index.ts';

vi.mock('@/shared/designer/EditorCommandContext.ts', () => ({useEditorCommands: () => ({has: () => false})}));
vi.mock('@/shared/designer/EditorShellContext.ts', () => ({useEditorShell: () => ({readShortcutHint: () => undefined})}));
vi.mock('@/shared/designer/EditorWorkspaceContext.ts', () => ({useEditorWorkspace: () => undefined}));

import type {EditorCanvasActivation} from '@/plugins/editor-canvas/EditorCanvasActivationContext.tsx';
import {useCanvasContextMenu} from '@/plugins/editor-canvas/context-menu/useCanvasContextMenu.tsx';
import {CanvasInputState} from '@/plugins/editor-canvas/state/CanvasInputState.ts';

function createActivation(targetIds: string[] = []) {
    const inputState = new CanvasInputState(() => true);
    const scene = {isActive: () => true};
    return {
        inputState,
        eventOperateStore: {targetIds},
        actions: {},
        sceneStore: {readLayerConfigs: () => ({})},
        readScene: () => scene,
        canEdit: () => true,
    };
}

function CanvasMenu({activation, children}: {activation: EditorCanvasActivation; children: ReactElement}) {
    const {Region} = getContext().get('editor-canvas', 'contextMenu');
    const menuProps = useCanvasContextMenu({activation});
    return <Region {...menuProps}>{children}</Region>;
}

describe('canvas context menu region lifecycle', () => {
    let runtime: Visloom | undefined;
    beforeEach(async () => { runtime = await startCanvasContextMenuFixture(); });
    afterEach(() => runtime?.stop());

    test('prepares only the right-clicked canvas and releases it on unmount', async () => {
        const activation = createActivation();
        const prepare = vi.fn(() => []);
        activation.inputState.setCanvasMenuPrepare(prepare);
        const view = render(<CanvasMenu activation={activation as never}>
            <div data-testid="canvas"/>
        </CanvasMenu>);
        const canvas = screen.getByTestId('canvas');

        fireEvent.contextMenu(document.body, {clientX: 5, clientY: 12});
        expect(prepare).not.toHaveBeenCalled();
        fireEvent.contextMenu(canvas, {clientX: 18, clientY: 27});
        expect(prepare).toHaveBeenCalledWith([18, 27]);
        expect(activation.inputState.menu.isOpen()).toBe(true);
        await screen.findByRole('menu', {name: '画布操作'});

        view.unmount();
        fireEvent.contextMenu(canvas, {clientX: 30, clientY: 40});
        expect(prepare).toHaveBeenCalledOnce();
        expect(activation.inputState.menu.isOpen()).toBe(false);
    });

    test('opens safely while an undone layer is still present in the previous selection', async () => {
        const activation = createActivation(['removed-loop']);
        render(<CanvasMenu activation={activation as never}><div data-testid="canvas"/></CanvasMenu>);
        fireEvent.contextMenu(screen.getByTestId('canvas'));
        expect(await screen.findByRole('menuitem', {name: '打开 DevTools'})).toBeVisible();
        expect(screen.queryByRole('menuitem', {name: '删除'})).toBeNull();
    });

    test('retains native menus inside editable and nested native regions', async () => {
        const {Region} = createContextMenuFixture();
        const actions = [{id: 'custom', label: '自定义操作', onSelect: vi.fn()}];
        render(<Region label="外层操作" items={actions}>
            <div data-testid="outer">
                <input aria-label="文本输入"/>
                <Region mode="native" label="内层" items={actions}>
                    <button type="button">原生区域</button>
                </Region>
            </div>
        </Region>);

        expect(fireEvent.contextMenu(screen.getByRole('textbox'))).toBe(true);
        expect(fireEvent.contextMenu(screen.getByRole('button', {name: '原生区域'}))).toBe(true);
        expect(screen.queryByRole('menu')).toBeNull();
        expect(fireEvent.contextMenu(screen.getByTestId('outer'))).toBe(false);
        expect(await screen.findByRole('menu', {name: '外层操作'})).toBeVisible();
    });

    test('revalidates a disabled action against the captured target before executing it', async () => {
        const {Region} = createContextMenuFixture();
        const select = vi.fn();
        let locked = false;
        let id = 'first';
        render(<Region label="操作" resolveContext={() => ({id})} items={[{
            id: 'change', label: '改动', disabled: ({id}) => id === 'first' && locked, onSelect: select,
        }]}>
            <button type="button">目标</button>
        </Region>);
        const trigger = screen.getByRole('button', {name: '目标'});
        fireEvent.contextMenu(trigger);
        const action = await screen.findByRole('menuitem', {name: '改动'});
        id = 'second';
        locked = true;
        fireEvent.click(action);
        expect(select).not.toHaveBeenCalled();

        locked = false;
        fireEvent.click(action);
        expect(select).toHaveBeenCalledExactlyOnceWith({id: 'first'});
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(trigger).toHaveFocus();
    });
});
