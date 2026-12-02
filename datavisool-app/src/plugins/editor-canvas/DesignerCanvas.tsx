/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import React, {lazy, memo, Suspense, useEffect} from 'react';
import {observer} from "mobx-react";
import LayerUtil from "@/plugins/editor-canvas/layers/LayerUtil";
import {Loading} from "@datavisool/ui";
import type {EditorCanvasProps, EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {EditorShortcutInputQuery} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {getContext} from '@/visloom/index.ts';
import {useEditorCanvasActivation} from '@/plugins/editor-canvas/EditorCanvasActivationContext.tsx';
import DesignerInteractionEngine from "@/plugins/editor-canvas/interaction/DesignerInteractionEngine.tsx";
import ArtboardOverlay from './ArtboardOverlay.tsx';
import {useCanvasContextMenu} from './context-menu/useCanvasContextMenu.tsx';
import './DesignerCanvas.less';
import {contextMenuKey} from '@datavisool/sdk/plugin/contracts/contextMenu';

const DesignerRuler = lazy(() => import('./DesignerRuler.tsx'));
const DesignerDragScaleContainer = lazy(() => import('./DesignerDragScaleContainer.tsx'));


interface CanvasProps extends EditorCanvasProps {
    input: EditorShortcutInputQuery;
    canvas: Pick<EditorCanvasService, 'readSelection' | 'renameLayer' | 'updateBaseTextContent'>;
    onLayerDoubleClick(id: string | null): void;
}

const DesignerCanvas = memo(observer(({project, overlay, getCanvasInsets, canvas, input, onLayerDoubleClick}: CanvasProps) => {
    const activation = useEditorCanvasActivation();
    const {ContextMenuWrapper} = getContext().get(contextMenuKey);
    const menuProps = useCanvasContextMenu({activation});
    const {inputState} = activation;
    const canEdit = activation.canEdit();
    useEffect(() => {
        if (!canEdit) return;
        const updatePointerTarget = (event: PointerEvent) => inputState.setPointerTarget(event.target);
        document.addEventListener('pointerup', updatePointerTarget);
        return () => document.removeEventListener('pointerup', updatePointerTarget);
    }, [canEdit, inputState]);
    activation.sceneStore.revision;
    const layerConfigs = {...activation.sceneStore.readLayerConfigs()};
    const workspace = activation.readWorkspace();
    const projectCanvas = project.renderCanvas({
        renameLayer: canvas.renameLayer,
        updateBaseTextContent: canvas.updateBaseTextContent,
        auxiliaryBorder: activation.readAuxiliaryBorder(),
        enableEvent: activation.sceneStore.readOptions().enableEvent,
    });

    const updateActive = (e: React.MouseEvent) => {
        if (!activation.canEdit()) return;
        let targetIds = [...canvas.readSelection().ids];
        if (targetIds.length === 0) {
            onLayerDoubleClick(null);
            return;
        }
        // 如果没有按下shift键，则进行分组场景下的计算，反之则直接选中激活组件配置
        if (!e.shiftKey)
            targetIds = LayerUtil.findTopGroupLayer(targetIds, true, layerConfigs);
        if (targetIds.length === 1) onLayerDoubleClick(targetIds[0]);
    }

    return (
        <Suspense fallback={<Loading/>}>
            <ContextMenuWrapper {...menuProps}>
                <div style={{outline: 'none', pointerEvents: canEdit ? undefined : 'none'}} className="datavisool-event-container" tabIndex={-1}>
                    <DesignerRuler canvasSize={{width: projectCanvas.width, height: projectCanvas.height}}>
                        <DesignerDragScaleContainer
                            onDoubleClick={updateActive}
                            input={input}
                            getCanvasInsets={getCanvasInsets}
                            canvasSize={{width: projectCanvas.width, height: projectCanvas.height}}
                            filterStyle={projectCanvas.filterStyle}
                            loopScene={Boolean(workspace?.loopPath?.length)}>
                            <DesignerInteractionEngine input={input}>
                                {projectCanvas.content}
                                {overlay}
                            </DesignerInteractionEngine>
                        </DesignerDragScaleContainer>
                    </DesignerRuler>
                    <ArtboardOverlay canvasSize={{width: projectCanvas.width, height: projectCanvas.height}} nested={Boolean(workspace?.nested)}/>
                </div>
            </ContextMenuWrapper>
        </Suspense>
    );
}))


export default DesignerCanvas;
