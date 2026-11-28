/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {ReactNode} from 'react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useEditorShell} from '@/shared/designer/EditorShellContext.ts';
import type {EditorShellService} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {ContextMenuAction, ContextMenuEntry, ContextMenuTrigger, ContextMenuWrapperProps} from '@datavisool/sdk/plugin/contracts/contextMenu';
import type {DesignerEditingScene} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {CanvasMenuCandidate} from '../state/CanvasInputState.ts';
import {useEditorWorkspace} from '@/shared/designer/EditorWorkspaceContext.ts';
import LayerUtil from "@/plugins/editor-canvas/layers/LayerUtil";
import type {EditorCanvasActivation} from '../EditorCanvasActivationContext.tsx';
import {
    AlignBottomTwo,
    AlignLeftTwo,
    AlignRightTwo,
    AlignTopTwo,
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Clear,
    Command,
    Copy,
    CopyOne,
    Cycle,
    DeleteKey,
    DeleteOne,
    Down,
    Group,
    LinkRight,
    Lock,
    Layers,
    PageTemplate,
    PreviewClose,
    ToBottomOne,
    ToTopOne,
    Unlock,
    Ungroup,
    Up
} from "@icon-park/react";
import {SHORTCUT_ACTION_IDS, type ShortcutActionId} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {
    getSelectionLockState,
} from "@/plugins/editor-canvas/selection/SelectionPolicy.ts";
import './CanvasContextMenu.less';


const renderShortcutKey = (part: string, uiTranslate: (source: string) => string): ReactNode => {
    const iconProps = {
        className: 'context-menu-shortcut-key-icon',
        size: 13,
        strokeWidth: 3,
        'aria-label': uiTranslate(part),
    };

    switch (part) {
        case 'Command':
            return <Command {...iconProps}/>;
        case 'Option':
            return <span className="context-menu-shortcut-key-symbol" aria-label={uiTranslate(part)}>⌥</span>;
        case 'Backspace':
            return <DeleteKey {...iconProps}/>;
        case '方向上键':
            return <ArrowUp {...iconProps}/>;
        case '方向下键':
            return <ArrowDown {...iconProps}/>;
        case '方向左键':
            return <ArrowLeft {...iconProps}/>;
        case '方向右键':
            return <ArrowRight {...iconProps}/>;
        default:
            return uiTranslate(part);
    }
};

const getShortcut = (actionId: ShortcutActionId, shell: EditorShellService, uiTranslate: (source: string) => string): ReactNode | undefined => {
    return shell.readShortcutHint(actionId)?.map((part, index) => (
        <span className="context-menu-shortcut-part" key={`${actionId}-${part}-${index}`}>
            {index > 0 ? <span className="context-menu-shortcut-separator">+</span> : null}
            <span className="context-menu-shortcut-key">
                {renderShortcutKey(part, uiTranslate)}
            </span>
        </span>
    ));
};

interface CanvasMenuTarget {
    readonly scene: DesignerEditingScene;
    readonly selection: readonly string[];
    readonly candidates: readonly CanvasMenuCandidate[];
}

interface CanvasContextMenuOptions {
    readonly activation: EditorCanvasActivation;
    readonly surface?: 'canvas' | 'layers';
    readonly disabled?: boolean;
    isCurrent?(): boolean;
}

export function useCanvasContextMenu({
    activation, surface = 'canvas', disabled, isCurrent,
}: CanvasContextMenuOptions): Omit<ContextMenuWrapperProps<CanvasMenuTarget>, 'children'> {
    const uiTranslate = useDataVisoolUITranslate();
    const workspace = useEditorWorkspace();
    const shell = useEditorShell();
    const {eventOperateStore, inputState, actions, sceneStore} = activation;
    const canUseMenu = () => !disabled && (isCurrent?.() ?? true) && activation.canEdit();

    const resolveContext = ({target, region, source, position}: ContextMenuTrigger): CanvasMenuTarget | undefined => {
        const scene = activation.readScene();
        if (!scene || !canUseMenu()) return;
        const layers = sceneStore.readLayerConfigs();
        let candidates: readonly CanvasMenuCandidate[] = [];
        if (surface === 'layers') {
            const row = target.closest<HTMLElement>('[data-id]');
            const rowId = row && region.contains(row) ? row.dataset.id : undefined;
            if (rowId && layers[rowId]) {
                if (!eventOperateStore.targetIds.includes(rowId)) eventOperateStore.setTargetIds([rowId], 'layer-list');
            } else if (source === 'pointer') {
                eventOperateStore.setTargetIds([], 'layer-list');
            }
        } else if (source === 'pointer') {
            candidates = inputState.prepareCanvasMenu(position);
        }
        return {scene, candidates, selection: eventOperateStore.targetIds.filter(id => Boolean(layers[id]))};
    };

    const action = (
        id: string, label: string, Icon: typeof Copy, onSelect: () => unknown, shortcut?: ShortcutActionId,
    ): ContextMenuAction<CanvasMenuTarget> => ({
        id, label: uiTranslate(label), icon: <Icon/>, onSelect,
        shortcut: shortcut && getShortcut(shortcut, shell, uiTranslate),
    });

    const items = ({scene, selection, candidates}: CanvasMenuTarget): readonly ContextMenuEntry<CanvasMenuTarget>[] => {
        if (!canUseMenu() || activation.readScene() !== scene) return [];
        const layers = sceneStore.readLayerConfigs();
        const targetIds = eventOperateStore.targetIds.filter(id => Boolean(layers[id]));
        if (targetIds.length !== selection.length || selection.some(id => !targetIds.includes(id))) return [];

        const pickLayers = candidates.filter(candidate => Boolean(layers[candidate.id]));
        const menu: ContextMenuEntry<CanvasMenuTarget>[] = [];
        if (pickLayers.length) menu.push({
            id: 'choose-layer', type: 'submenu', label: uiTranslate('选择图层'), icon: <Layers/>,
            items: pickLayers.map(({id, locked, name}) => ({
                id,
                label: `${locked ? '🔒 ' : ''}${name}`,
                icon: locked ? <Lock/> : <Layers/>,
                onSelect: () => eventOperateStore.setTargetIds([id], 'context-menu', {kind: 'inspect', id}),
            })),
        });
        if (!targetIds.length) return menu;

        const selected: ContextMenuEntry<CanvasMenuTarget>[] = [
            action('clone', '克隆', CopyOne, actions.doClone, SHORTCUT_ACTION_IDS.CLONE),
            action('copy', '复制', Copy, actions.doCopy, SHORTCUT_ACTION_IDS.COPY),
            action('up', '上移', Up, actions.layerMoveUp, SHORTCUT_ACTION_IDS.LAYER_MOVE_UP),
            action('down', '下移', Down, actions.layerMoveDown, SHORTCUT_ACTION_IDS.LAYER_MOVE_DOWN),
            action('top', '置顶', ToTopOne, actions.layerToTop, SHORTCUT_ACTION_IDS.LAYER_TO_TOP),
            action('bottom', '置底', ToBottomOne, actions.layerToBottom, SHORTCUT_ACTION_IDS.LAYER_TO_BOTTOM),
            {...action('delete', '删除', DeleteOne, actions.doDelete, SHORTCUT_ACTION_IDS.DELETE), className: 'context-menu-item-danger'},
            action('hide', '隐藏', PreviewClose, actions.doHide, SHORTCUT_ACTION_IDS.HIDE),
        ];
        selected.push(...activation.readSelectionMenuItems().map(item => ({
            ...item,
            label: uiTranslate(item.label),
            onSelect: () => item.onSelect({sceneVersion: scene.version, selection: [...selection]}),
        })));
        if (activation.readTemplateService()) {
            selected.push({
                ...action('save-template', '存为模板', PageTemplate, () => {
                    const templates = activation.readTemplateService();
                    if (!templates || !canUseMenu() || activation.readScene() !== scene) return;
                    const snapshot = activation.readSelectionTemplate();
                    if (snapshot?.sceneVersion === scene.version) return templates.saveSelectionAsTemplate(snapshot);
                }),
                restoreFocus: false,
            });
        }
        selected.push(action('clean-empty-groups', '清理空分组', Clear, actions.cleanEmptyGroupings));

        const {hasLocked, hasUnlocked} = getSelectionLockState(targetIds, layers);
        if (hasLocked) selected.push(action('unlock', '解锁', Unlock, actions.doUnLock, SHORTCUT_ACTION_IDS.UNLOCK));
        if (hasUnlocked) selected.push(action('lock', '锁定', Lock, actions.doLock, SHORTCUT_ACTION_IDS.LOCK));
        if (targetIds.length === 1 && layers[targetIds[0]]?.type === 'LoopContainer') selected.push({
            ...action('enter-loop', '循环容器', Cycle, () => workspace?.enterLoopContainer(targetIds[0])),
            restoreFocus: false,
        });
        if (targetIds.length > 1) {
            selected.splice(6, 0,
                action('align-top', '上对齐', AlignTopTwo, actions.groupTopAligned, SHORTCUT_ACTION_IDS.ALIGN_TOP),
                action('align-bottom', '下对齐', AlignBottomTwo, actions.groupBottomAligned, SHORTCUT_ACTION_IDS.ALIGN_BOTTOM),
                action('align-left', '左对齐', AlignLeftTwo, actions.groupLeftAligned, SHORTCUT_ACTION_IDS.ALIGN_LEFT),
                action('align-right', '右对齐', AlignRightTwo, actions.groupRightAligned, SHORTCUT_ACTION_IDS.ALIGN_RIGHT),
            );
            if (!LayerUtil.hasSameGroup(targetIds, layers))
                selected.push(action('group', '编组', Group, actions.doGrouping, SHORTCUT_ACTION_IDS.GROUP));
        }
        const groupIds = LayerUtil.findTopGroupLayer(targetIds, true, layers);
        if (groupIds.some(id => layers[id]?.type === 'group'))
            selected.push(action('ungroup', '解组', Ungroup, actions.doUnGrouping, SHORTCUT_ACTION_IDS.UNGROUP));
        if (targetIds.every(id => layers[id]?.pid))
            selected.push(action('leave-group', '移出分组', LinkRight, actions.removeFromGroup, SHORTCUT_ACTION_IDS.REMOVE_FROM_GROUP));
        return [...menu, ...selected];
    };

    return {
        label: uiTranslate(surface === 'canvas' ? '画布操作' : '图层操作'),
        className: 'canvas-context-menu',
        width: 240,
        scope: inputState.menu,
        deferPointerOpen: surface === 'canvas' ? inputState.rightButton.deferPointerOpen : undefined,
        disabled: !canUseMenu(),
        resolveContext,
        items,
    };
}
