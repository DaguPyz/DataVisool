/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import '@/plugins/editor-canvas/DesignerFooter.less';
import {observer} from 'mobx-react';
import {type ReactNode} from 'react';
import {ClickTap, Magnet, Ruler} from '@icon-park/react';
import {DesignerScene} from '@datavisool/sdk/types';
import {useEditorCanvasActivation} from '@/plugins/editor-canvas/EditorCanvasActivationContext.tsx';
import useToolbarMagnification from '@/shared/components/toolbar/useToolbarMagnification.ts';

const sceneMap = {
    [DesignerScene.DEFAULT]: '主项目',
    [DesignerScene.SUB_PROJECT]: '子项目',
    [DesignerScene.LOOP_CONTAINER]: '循环容器',
};

const DesignerFooter = observer(({inspectorAction}: {inspectorAction?: ReactNode}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const activation = useEditorCanvasActivation();
    const {viewportStore, sceneStore} = activation;
    const toolbarRef = useToolbarMagnification();
    sceneStore.revision;
    const scene = activation.readScene();
    const workspace = activation.readWorkspace();
    const options = sceneStore.readOptions();
    if (!scene) return null;
    const layerConfigs = sceneStore.readLayerConfigs();
    const enableEvent = options.enableEvent ?? false;
    const enableAdsorption = options.enableAdsorption ?? false;
    const designerScene = !workspace?.nested
        ? DesignerScene.DEFAULT
        : workspace.loopPath?.length
            ? DesignerScene.LOOP_CONTAINER
            : DesignerScene.SUB_PROJECT;
    const editable = activation.canEdit();
    const toggleEnableEvent = () => sceneStore.updateOptions({enableEvent: !enableEvent});
    const toggleAdsorption = () => sceneStore.updateOptions({enableAdsorption: !enableAdsorption});
    return (
        <div className="datavisool-designer-footer" data-viewport-ui="">
            <div ref={toolbarRef} className="workspace-footer-actions" role="group" aria-label={uiTranslate("编辑辅助操作")} data-toolbar-magnification="">
                <button type="button" className={`workspace-icon-button workspace-footer-button ${enableEvent ? 'is-active' : ''}`}
                        aria-label={uiTranslate("允许触发组件原生事件")} aria-pressed={enableEvent} title={uiTranslate("允许触发组件原生事件")}
                        disabled={!editable} onClick={toggleEnableEvent}><ClickTap theme="outline" size={18}/></button>
                <button type="button" className={`workspace-icon-button workspace-footer-button ${enableAdsorption ? 'is-active' : ''}`}
                        aria-label={uiTranslate("开启排版吸附")} aria-pressed={enableAdsorption} title={uiTranslate("开启排版吸附")}
                        disabled={!editable} onClick={toggleAdsorption}><Magnet theme="outline" size={18}/></button>
                <button type="button" className={`workspace-icon-button workspace-footer-button ${viewportStore.showRulers ? 'is-active' : ''}`}
                        aria-label={uiTranslate("显示标尺")} aria-pressed={viewportStore.showRulers} title={uiTranslate("显示标尺")}
                        disabled={!editable} onClick={() => viewportStore.toggleRulers()}><Ruler theme="outline" size={18}/></button>
                {inspectorAction}
            </div>
            <div className="workspace-footer-status" title={uiTranslate('{name} · {scene} · {count} 个图层', {name: scene.name ?? '', scene: uiTranslate(sceneMap[designerScene]), count: Object.keys(layerConfigs).length})}>
                <span className="workspace-footer-project">{scene.name || uiTranslate("当前项目")}</span>
                <span>{uiTranslate(sceneMap[designerScene])}</span>
                <span className="workspace-footer-separator" aria-hidden="true"/>
                <span>{uiTranslate("图层")}{" "}{Object.keys(layerConfigs).length}</span>
            </div>
        </div>
    );
});

export default DesignerFooter;
