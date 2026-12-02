/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import './CanvasToolbar.less';
import {observer} from 'mobx-react';
import {IconRepeat, IconHand, IconCursor, IconRectangle, IconRedo, IconUndo} from '@datavisool/icons';
import {IdGenerate} from '@datavisool/sdk';
import {SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import type {EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {DesignerCatalog} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import {getContext} from '@/visloom/index.ts';
import {useEditorScene} from '@/shared/designer/EditorWorkspaceContext.ts';
import {useEditorLayout} from '@/shared/designer/EditorLayoutContext.ts';
import {useEditorCanvasActivation} from '@/plugins/editor-canvas/EditorCanvasActivationContext.tsx';
import {editorHistoryKey} from '@datavisool/sdk/plugin/contracts/editorHistory';

export const CanvasToolButtons = observer(() => {
    const uiTranslate = useDataVisoolUITranslate();
    const {viewportStore} = useEditorCanvasActivation();
    const editorLayout = useEditorLayout();
    const select = editorLayout.readShortcutHint(SHORTCUT_ACTION_IDS.CANVAS_TOOL_SELECT)?.join(' + ') || '已禁用';
    const hand = editorLayout.readShortcutHint(SHORTCUT_ACTION_IDS.CANVAS_TOOL_HAND)?.join(' + ') || '已禁用';
    return <>
        <button type="button" className={`workspace-icon-button ${viewportStore.toolMode === 'select' ? 'is-active' : ''}`}
                aria-label={uiTranslate("选择工具")} aria-pressed={viewportStore.toolMode === 'select'} title={uiTranslate('选择工具 ({shortcut})', {shortcut: uiTranslate(select)})}
                onClick={() => viewportStore.setToolMode('select')}><IconCursor size={19}/></button>
        <button type="button" className={`workspace-icon-button ${viewportStore.toolMode === 'hand' ? 'is-active' : ''}`}
                aria-label={uiTranslate("抓手工具")} aria-pressed={viewportStore.toolMode === 'hand'} title={uiTranslate('抓手工具 ({shortcut})', {shortcut: uiTranslate(hand)})}
                onClick={() => viewportStore.setToolMode('hand')}><IconHand size={19}/></button>
    </>;
});

export const CanvasQuickAddButtons = observer(({canvas, catalog}: {canvas: Pick<EditorCanvasService, 'insertLayer'>; catalog: DesignerCatalog}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const scene = useEditorScene();
    const add = (type: 'BaseText' | 'BaseColorBlock') => {
        const component = catalog.getComponent(type);
        const config = scene?.readCanvasConfig();
        if (!component || !config) return;
        const {compName, width = 200, height = 200} = component.baseInfo;
        canvas.insertLayer({
            id: IdGenerate.generateId(), name: compName, type, width, height, lock: false, hide: false,
            x: Math.round(((config.width ?? 0) - width) / 2),
            y: Math.round(((config.height ?? 0) - height) / 2),
        });
    };
    return <>
        <button type="button" className="workspace-icon-button" aria-label={uiTranslate("添加基础文本")} title={uiTranslate("添加文本")}
                onClick={() => add('BaseText')}><span className="workspace-text-icon">T</span></button>
        <button type="button" className="workspace-icon-button" aria-label={uiTranslate("添加基础色块")} title={uiTranslate("添加基础色块")}
                onClick={() => add('BaseColorBlock')}><IconRectangle size={19}/></button>
    </>;
});

export function CanvasLoopButton({onCreate}: {onCreate(): void}) {
    const uiTranslate = useDataVisoolUITranslate();
    return <button type="button" className="workspace-icon-button" aria-label={uiTranslate("新建循环容器")} title={uiTranslate("循环容器")}
                   onClick={onCreate}>
        <IconRepeat size={19}/>
    </button>;
}

export function CanvasHistoryButtons() {
    const uiTranslate = useDataVisoolUITranslate();
    const history = getContext().get(editorHistoryKey);
    return <>
        <button type="button" className="workspace-icon-button" aria-label={uiTranslate("撤销")} title={uiTranslate("撤销 (Ctrl/⌘ Z)")}
                onClick={() => history.undo()}><IconUndo size={18}/></button>
        <button type="button" className="workspace-icon-button" aria-label={uiTranslate("重做")} title={uiTranslate("重做 (Ctrl/⌘ Shift Z)")}
                onClick={() => history.redo()}><IconRedo size={18}/></button>
    </>;
}
