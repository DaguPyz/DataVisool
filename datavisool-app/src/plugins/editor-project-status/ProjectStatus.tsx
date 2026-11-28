/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {observer} from 'mobx-react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {EditorRegionProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import './ProjectStatus.less';

export default observer(function ProjectStatus({project}: EditorRegionProps) {
    const uiTranslate = useDataVisoolUITranslate();
    const scene = project.editing?.readScene();
    if (!scene) return null;
    const workspace = project.editing?.read();
    const sceneLabel = !workspace?.nested ? '主项目' : workspace.loopPath?.length ? '循环容器' : '子项目';
    const layerCount = scene.readLayerCount?.() ?? Object.keys(scene.readLayerConfigs() ?? {}).length;
    return (
        <div className="workspace-footer-status" data-viewport-ui="" title={uiTranslate('{name} · {scene} · {count} 个图层', {name: scene.name ?? '', scene: uiTranslate(sceneLabel), count: layerCount})}>
            <span className="workspace-footer-project">{scene.name || uiTranslate("当前项目")}</span>
            <span>{uiTranslate(sceneLabel)}</span>
            <span className="workspace-footer-separator" aria-hidden="true"/>
            <span>{uiTranslate("图层")}{" "}{layerCount}</span>
        </div>
    );
});
