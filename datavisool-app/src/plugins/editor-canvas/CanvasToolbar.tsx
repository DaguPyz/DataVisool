/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import './CanvasToolbar.less';
import {IconRepeat, IconHand, IconCursor, IconRectangle, IconRedo, IconUndo} from '@datavisool/icons';
import {SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import type {EditorToolbarButton} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import type {ViewportStore} from './viewport/ViewportStore.ts';

export type CanvasQuickComponentType = 'BaseText' | 'BaseColorBlock';

interface CanvasToolbarActions {
    readonly viewport: Pick<ViewportStore, 'toolMode' | 'setToolMode'>;
    addComponent(type: CanvasQuickComponentType): void;
    addLoopContainer(): void;
    undo(): void;
    redo(): void;
}

export function createCanvasToolbarButtons({viewport, addComponent, addLoopContainer, undo, redo}: CanvasToolbarActions): EditorToolbarButton[] {
    return [
        {
            id: 'canvas-tool-select', group: 'tools', order: 10,
            label: '选择工具', title: '选择工具 ({shortcut})', shortcut: SHORTCUT_ACTION_IDS.CANVAS_TOOL_SELECT,
            icon: <IconCursor size={19}/>,
            isPressed: () => viewport.toolMode === 'select',
            onClick: () => viewport.setToolMode('select'),
        },
        {
            id: 'canvas-tool-hand', group: 'tools', order: 11,
            label: '抓手工具', title: '抓手工具 ({shortcut})', shortcut: SHORTCUT_ACTION_IDS.CANVAS_TOOL_HAND,
            icon: <IconHand size={19}/>,
            isPressed: () => viewport.toolMode === 'hand',
            onClick: () => viewport.setToolMode('hand'),
        },
        {
            id: 'canvas-quick-add-text', group: 'add', order: 21,
            label: '添加基础文本', title: '添加文本',
            icon: <span className="workspace-text-icon">T</span>,
            onClick: () => addComponent('BaseText'),
        },
        {
            id: 'canvas-quick-add-color-block', group: 'add', order: 22,
            label: '添加基础色块',
            icon: <IconRectangle size={19}/>,
            onClick: () => addComponent('BaseColorBlock'),
        },
        {
            id: 'canvas-loop', group: 'scene', order: 30,
            label: '新建循环容器', title: '循环容器',
            icon: <IconRepeat size={19}/>,
            onClick: addLoopContainer,
        },
        {
            id: 'canvas-history-undo', group: 'history', order: 50,
            label: '撤销', title: '撤销 (Ctrl/⌘ Z)',
            icon: <IconUndo size={18}/>,
            onClick: undo,
        },
        {
            id: 'canvas-history-redo', group: 'history', order: 51,
            label: '重做', title: '重做 (Ctrl/⌘ Shift Z)',
            icon: <IconRedo size={18}/>,
            onClick: redo,
        },
    ];
}
