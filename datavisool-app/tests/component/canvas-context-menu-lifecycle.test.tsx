/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import type {ReactElement} from 'react';
import {createContextMenuFixture, startCanvasContextMenuFixture} from './support/contextMenuFixture.ts';
import {getContext, type Visloom} from '@/visloom/index.ts';

vi.mock('@/shared/designer/EditorLayoutContext.ts', () => ({useEditorLayout: () => ({readShortcutHint: () => undefined})}));
vi.mock('@/shared/designer/EditorWorkspaceContext.ts', () => ({useEditorWorkspace: () => undefined}));

import type {EditorCanvasActivation} from '@/plugins/editor-canvas/EditorCanvasActivationContext.tsx';
import {useCanvasContextMenu} from '@/plugins/editor-canvas/context-menu/useCanvasContextMenu.tsx';
import {CanvasInputState} from '@/plugins/editor-canvas/state/CanvasInputState.ts';

const availableLayer = {id: 'available-layer', name: '可选图层', locked: false};

function createActivation(targetIds: string[] = []) {
    const inputState = new CanvasInputState(() => true);
    const scene = {isActive: () => true};
    return {
        inputState,
        eventOperateStore: {targetIds},
        actions: {},
        sceneStore: {readLayerConfigs: () => ({[availableLayer.id]: availableLayer})},
        readScene: () => scene,
        readSelectionMenuItems: () => [],
        canEdit: () => true,
    };
}

function CanvasMenu({activation, children}: {activation: EditorCanvasActivation; children: ReactElement}) {
    const {ContextMenuWrapper} = getContext().get('contextMenu');
    const menuProps = useCanvasContextMenu({activation});
    return <ContextMenuWrapper {...menuProps}>{children}</ContextMenuWrapper>;
}

describe('canvas context menu region lifecycle', () => {
    let runtime: Visloom | undefined;
    beforeEach(async () => { runtime = await startCanvasContextMenuFixture(); });
    afterEach(() => runtime?.stop());

    test('prepares only the right-clicked canvas and releases it on unmount', async () => {
        const activation = createActivation();
        const prepare = vi.fn(() => [availableLayer]);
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

    test('does not open a canvas menu when the previous selection only contains an undone layer', () => {
        const activation = createActivation(['removed-loop']);
        render(<CanvasMenu activation={activation as never}><div data-testid="canvas"/></CanvasMenu>);
        fireEvent.contextMenu(screen.getByTestId('canvas'));
        expect(activation.inputState.menu.isOpen()).toBe(false);
        expect(screen.queryByRole('menu', {name: '画布操作'})).toBeNull();
    });

    test('lets the canvas open after release and cancel after a pan or scene reset', async () => {
        const activation = createActivation();
        const {inputState} = activation;
        inputState.setCanvasMenuPrepare(() => [availableLayer]);
        const {rightButton} = inputState;
        render(<CanvasMenu activation={activation as never}><div data-testid="canvas"/></CanvasMenu>);
        const rightClick = () => fireEvent.contextMenu(screen.getByTestId('canvas'), {clientX: 18, clientY: 27});

        rightButton.beginRightPress();
        expect(rightClick()).toBe(false);
        expect(screen.queryByRole('menu')).toBeNull();
        act(() => rightButton.endRightPress(false));
        expect(await screen.findByRole('menu', {name: '画布操作'})).toBeVisible();

        act(() => rightButton.beginRightPress());
        expect(rightClick()).toBe(false);
        rightButton.startRightDrag();
        rightButton.endRightPress(true);
        expect(rightClick()).toBe(false);
        expect(screen.queryByRole('menu')).toBeNull();

        rightButton.beginRightPress();
        expect(rightClick()).toBe(false);
        inputState.reset();
        act(() => rightButton.endRightPress(false));
        expect(screen.queryByRole('menu')).toBeNull();
    });

    test('retains native menus inside editable and nested native regions', async () => {
        const {ContextMenuWrapper} = createContextMenuFixture();
        const actions = [{id: 'custom', label: '自定义操作', onSelect: vi.fn()}];
        render(<ContextMenuWrapper label="外层操作" items={actions}>
            <div data-testid="outer">
                <input aria-label="文本输入"/>
                <ContextMenuWrapper mode="native" label="内层" items={actions}>
                    <button type="button">原生区域</button>
                </ContextMenuWrapper>
            </div>
        </ContextMenuWrapper>);

        expect(fireEvent.contextMenu(screen.getByRole('textbox'))).toBe(true);
        expect(fireEvent.contextMenu(screen.getByRole('button', {name: '原生区域'}))).toBe(true);
        expect(screen.queryByRole('menu')).toBeNull();
        expect(fireEvent.contextMenu(screen.getByTestId('outer'))).toBe(false);
        expect(await screen.findByRole('menu', {name: '外层操作'})).toBeVisible();
    });

    test('revalidates a disabled action against the captured target before executing it', async () => {
        const {ContextMenuWrapper} = createContextMenuFixture();
        const select = vi.fn();
        let locked = false;
        let id = 'first';
        render(<ContextMenuWrapper label="操作" resolveContext={() => ({id})} items={[{
            id: 'change', label: '改动', disabled: ({id}) => id === 'first' && locked, onSelect: select,
        }]}>
            <button type="button">目标</button>
        </ContextMenuWrapper>);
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
