/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {Repair} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {EditorCanvasRepairFeature} from '@datavisool/sdk/plugin/contracts/editorCanvasRepair';
import type {} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';

const overlayId = 'project.repair';
const unavailable = () => new DOMException('画布修复已暂停或当前场景已切换。', 'AbortError');

/** 扫描与修复画布图层链路，并向编辑器登记菜单和弹窗。 */
export function createEditorCanvasRepairPlugin(): Plugin {
    return {
        id: 'editor-canvas-repair',
        version: '0.1.0',
        requires: ['editorCanvas', 'editorShell', 'editorProjectActions'],
        provides: ['editorCanvasRepair'],
        activate(context) {
            const {editorCanvas, editorShell, editorProjectActions} = context;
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
            context.provide('editorCanvasRepair', feature);

            const View = lazy(async () => {
                const {createCanvasRepairOverlay} = await import('./CanvasRepairOverlay.tsx');
                return {default: createCanvasRepairOverlay(feature, canEdit)};
            });
            context.onDispose(editorShell.registerOverlay({id: overlayId, group: 'workspace', View}));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'canvas-repair',
                label: '画布修复',
                order: 10,
                icon: createElement(Repair, {theme: 'outline', size: 17}),
                onSelect() { if (canEdit()) editorShell.openOverlay(overlayId); },
            }));
            context.onStop({
                pause() { accepting = false; generation++; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => { active = false; });
        },
    };
}
