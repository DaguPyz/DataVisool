/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconWrench} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {editorCanvasRepairKey, type EditorCanvasRepairFeature} from '@datavisool/sdk/plugin/contracts/editorCanvasRepair';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {createProjectDialog} from '@/shared/designer/createProjectDialog.tsx';

const dialogId = 'project.repair';
const unavailable = () => new DOMException('画布修复已暂停或当前场景已切换。', 'AbortError');

/** 扫描与修复画布图层链路，并向编辑器登记菜单和弹窗。 */
export function createEditorCanvasRepairPlugin(): Plugin {
    return {
        id: 'editor-canvas-repair',
        name: '画布修复',
        description: '检查项目画布的图层结构，并为可修复的问题提供处理入口。',
        logo: {type: 'icon', name: 'IconWrench'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorCanvasKey, editorShellKey, editorProjectActionsKey, globalMessageKey],
        provides: [editorCanvasRepairKey],
        activate(context) {
            const editorCanvas = context.get(editorCanvasKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            let active = true;
            let accepting = true;
            let generation = 0;
            const canEdit = () => active && accepting;
            const feature: EditorCanvasRepairFeature = {
                async prepare() {
                    if (!canEdit()) throw unavailable();
                    const requestGeneration = generation;
                    const [editing, {createCanvasRepairService}] = await Promise.all([
                        editorCanvas.prepareLayerEditing(), import('./canvasRepair.ts'),
                    ]);
                    if (!canEdit() || generation !== requestGeneration || !editing.canEdit()) throw unavailable();
                    return createCanvasRepairService(editing, () => active, canEdit);
                },
            };
            context.provide(editorCanvasRepairKey, feature);

            const RepairDialog = lazy(async () => {
                const {createCanvasRepairOverlay} = await import('./CanvasRepairOverlay.tsx');
                return {default: createCanvasRepairOverlay(feature, canEdit)};
            });
            const repairDialog = createProjectDialog(RepairDialog, canEdit);
            context.onDispose(context.get(editorShellKey).registerProjectView({id: dialogId, View: repairDialog.View}));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'canvas-repair',
                label: '画布修复',
                order: 10,
                icon: createElement(IconWrench, {size: 17}),
                onSelect() { repairDialog.open(); },
            }));
            context.onStop({
                pause() { accepting = false; generation++; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => { active = false; });
        },
    };
}
