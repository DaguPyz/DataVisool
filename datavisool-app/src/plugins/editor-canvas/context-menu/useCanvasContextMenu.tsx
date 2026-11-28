/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {ReactNode} from 'react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useEditorLayout} from '@/shared/designer/EditorLayoutContext.ts';
import type {EditorLayoutService} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {ContextMenuAction, ContextMenuEntry, ContextMenuTrigger, ContextMenuWrapperProps} from '@datavisool/sdk/plugin/contracts/contextMenu';
import type {DesignerEditingScene} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {CanvasMenuCandidate} from '../state/CanvasInputState.ts';
import {useEditorWorkspace} from '@/shared/designer/EditorWorkspaceContext.ts';
import LayerUtil from "@/plugins/editor-canvas/layers/LayerUtil";
import type {EditorCanvasActivation} from '../EditorCanvasActivationContext.tsx';
import {
    IconAlignBottom,
    IconAlignLeft,
    IconAlignRight,
    IconAlignTop,
    IconArrowDown,
    IconArrowLeft,
    IconArrowRight,
    IconArrowUp,
    IconEraser,
    IconCommand,
    IconCopy,
    IconCopyDocument,
    IconRepeat,
    IconBackspace,
    IconRemove,
    IconChevronDown,
    IconGroup,
    IconDetach,
    IconLock,
    IconLayers,
    IconTemplate,
    IconEyeOff,
    IconSendToBack,
    IconBringToFront,
    IconUnlock,
    IconUngroup,
    IconChevronUp
} from "@datavisool/icons";
import {SHORTCUT_ACTION_IDS, type ShortcutActionId} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {
    getSelectionLockState,
} from "@/plugins/editor-canvas/selection/SelectionPolicy.ts";
import './CanvasContextMenu.less';


const renderShortcutKey = (part: string, uiTranslate: (source: string) => string): ReactNode => {
    const iconProps = {
        className: 'context-menu-shortcut-key-icon',
        size: 13,
        strokeWidth: 1.5,
        'aria-label': uiTranslate(part),
    };

    switch (part) {
        case 'Command':
            return <IconCommand {...iconProps}/>;
        case 'Option':
            return <span className="context-menu-shortcut-key-symbol" aria-label={uiTranslate(part)}>⌥</span>;
        case 'Backspace':
            return <IconBackspace {...iconProps}/>;
        case '方向上键':
            return <IconArrowUp {...iconProps}/>;
        case '方向下键':
            return <IconArrowDown {...iconProps}/>;
        case '方向左键':
            return <IconArrowLeft {...iconProps}/>;
        case '方向右键':
            return <IconArrowRight {...iconProps}/>;
        default:
            return uiTranslate(part);
    }
};

const getShortcut = (actionId: ShortcutActionId, editorLayout: EditorLayoutService, uiTranslate: (source: string) => string): ReactNode | undefined => {
    return editorLayout.readShortcutHint(actionId)?.map((part, index) => (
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
    const editorLayout = useEditorLayout();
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
        id: string, label: string, Icon: typeof IconCopy, onSelect: () => unknown, shortcut?: ShortcutActionId,
    ): ContextMenuAction<CanvasMenuTarget> => ({
        id, label: uiTranslate(label), icon: <Icon/>, onSelect,
        shortcut: shortcut && getShortcut(shortcut, editorLayout, uiTranslate),
    });

    const items = ({scene, selection, candidates}: CanvasMenuTarget): readonly ContextMenuEntry<CanvasMenuTarget>[] => {
        if (!canUseMenu() || activation.readScene() !== scene) return [];
        const layers = sceneStore.readLayerConfigs();
        const targetIds = eventOperateStore.targetIds.filter(id => Boolean(layers[id]));
        if (targetIds.length !== selection.length || selection.some(id => !targetIds.includes(id))) return [];

        const pickLayers = candidates.filter(candidate => Boolean(layers[candidate.id]));
        const menu: ContextMenuEntry<CanvasMenuTarget>[] = [];
        if (pickLayers.length) menu.push({
            id: 'choose-layer', type: 'submenu', label: uiTranslate('选择图层'), icon: <IconLayers/>,
            items: pickLayers.map(({id, locked, name}) => ({
                id,
                label: `${locked ? '🔒 ' : ''}${name}`,
                icon: locked ? <IconLock/> : <IconLayers/>,
                onSelect: () => eventOperateStore.setTargetIds([id], 'context-menu', {kind: 'inspect', id}),
            })),
        });
        if (!targetIds.length) return menu;

        const selected: ContextMenuEntry<CanvasMenuTarget>[] = [
            action('clone', '克隆', IconCopyDocument, actions.doClone, SHORTCUT_ACTION_IDS.CLONE),
            action('copy', '复制', IconCopy, actions.doCopy, SHORTCUT_ACTION_IDS.COPY),
            action('up', '上移', IconChevronUp, actions.layerMoveUp, SHORTCUT_ACTION_IDS.LAYER_MOVE_UP),
            action('down', '下移', IconChevronDown, actions.layerMoveDown, SHORTCUT_ACTION_IDS.LAYER_MOVE_DOWN),
            action('top', '置顶', IconBringToFront, actions.layerToTop, SHORTCUT_ACTION_IDS.LAYER_TO_TOP),
            action('bottom', '置底', IconSendToBack, actions.layerToBottom, SHORTCUT_ACTION_IDS.LAYER_TO_BOTTOM),
            {...action('delete', '删除', IconRemove, actions.doDelete, SHORTCUT_ACTION_IDS.DELETE), className: 'context-menu-item-danger'},
            action('hide', '隐藏', IconEyeOff, actions.doHide, SHORTCUT_ACTION_IDS.HIDE),
        ];
        selected.push(...activation.readSelectionMenuItems().map(item => ({
            ...item,
            label: uiTranslate(item.label),
            onSelect: () => item.onSelect({sceneVersion: scene.version, selection: [...selection]}),
        })));
        if (activation.readTemplateService()) {
            selected.push({
                ...action('save-template', '存为模板', IconTemplate, () => {
                    const templates = activation.readTemplateService();
                    if (!templates || !canUseMenu() || activation.readScene() !== scene) return;
                    const snapshot = activation.readSelectionTemplate();
                    if (snapshot?.sceneVersion === scene.version) return templates.saveSelectionAsTemplate(snapshot);
                }),
                restoreFocus: false,
            });
        }
        selected.push(action('clean-empty-groups', '清理空分组', IconEraser, actions.cleanEmptyGroupings));

        const {hasLocked, hasUnlocked} = getSelectionLockState(targetIds, layers);
        if (hasLocked) selected.push(action('unlock', '解锁', IconUnlock, actions.doUnLock, SHORTCUT_ACTION_IDS.UNLOCK));
        if (hasUnlocked) selected.push(action('lock', '锁定', IconLock, actions.doLock, SHORTCUT_ACTION_IDS.LOCK));
        if (targetIds.length === 1 && layers[targetIds[0]]?.type === 'LoopContainer') selected.push({
            ...action('enter-loop', '循环容器', IconRepeat, () => workspace?.enterLoopContainer(targetIds[0])),
            restoreFocus: false,
        });
        if (targetIds.length > 1) {
            selected.splice(6, 0,
                action('align-top', '上对齐', IconAlignTop, actions.groupTopAligned, SHORTCUT_ACTION_IDS.ALIGN_TOP),
                action('align-bottom', '下对齐', IconAlignBottom, actions.groupBottomAligned, SHORTCUT_ACTION_IDS.ALIGN_BOTTOM),
                action('align-left', '左对齐', IconAlignLeft, actions.groupLeftAligned, SHORTCUT_ACTION_IDS.ALIGN_LEFT),
                action('align-right', '右对齐', IconAlignRight, actions.groupRightAligned, SHORTCUT_ACTION_IDS.ALIGN_RIGHT),
            );
            if (!LayerUtil.hasSameGroup(targetIds, layers))
                selected.push(action('group', '编组', IconGroup, actions.doGrouping, SHORTCUT_ACTION_IDS.GROUP));
        }
        const groupIds = LayerUtil.findTopGroupLayer(targetIds, true, layers);
        if (groupIds.some(id => layers[id]?.type === 'group'))
            selected.push(action('ungroup', '解组', IconUngroup, actions.doUnGrouping, SHORTCUT_ACTION_IDS.UNGROUP));
        if (targetIds.every(id => layers[id]?.pid))
            selected.push(action('leave-group', '移出分组', IconDetach, actions.removeFromGroup, SHORTCUT_ACTION_IDS.REMOVE_FROM_GROUP));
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
