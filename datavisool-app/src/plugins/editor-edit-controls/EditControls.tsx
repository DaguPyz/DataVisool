/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense} from 'react';
import {observer} from 'mobx-react';
import {ClickTap, Magnet, Ruler} from '@icon-park/react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {EditorCanvasControls} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {useEditorShell} from '@/shared/designer/EditorShellContext.ts';
import useToolbarMagnification from '@/shared/components/toolbar/useToolbarMagnification.ts';
import '@/shared/components/toolbar/WorkspaceControls.less';
import './EditControls.less';

export default observer(function EditControls({controls}: {controls: EditorCanvasControls}) {
    const uiTranslate = useDataVisoolUITranslate();
    const toolbarRef = useToolbarMagnification();
    const InspectorAction = useEditorShell().readView('inspectorAction');
    const {enableEvent, enableAdsorption, editable} = controls;
    const toggleEnableEvent = () => controls.updateOptions({enableEvent: !enableEvent});
    const toggleAdsorption = () => controls.updateOptions({enableAdsorption: !enableAdsorption});
    return (
        <div ref={toolbarRef} className="workspace-footer-actions" role="group" aria-label={uiTranslate("编辑辅助操作")} data-viewport-ui="" data-toolbar-magnification="">
            <button type="button" className={`workspace-icon-button workspace-footer-button ${enableEvent ? 'is-active' : ''}`}
                    aria-label={uiTranslate("允许触发组件原生事件")} aria-pressed={enableEvent} title={uiTranslate("允许触发组件原生事件")}
                    disabled={!editable} onClick={toggleEnableEvent}><ClickTap theme="outline" size={18}/></button>
            <button type="button" className={`workspace-icon-button workspace-footer-button ${enableAdsorption ? 'is-active' : ''}`}
                    aria-label={uiTranslate("开启排版吸附")} aria-pressed={enableAdsorption} title={uiTranslate("开启排版吸附")}
                    disabled={!editable} onClick={toggleAdsorption}><Magnet theme="outline" size={18}/></button>
            <button type="button" className={`workspace-icon-button workspace-footer-button ${controls.showRulers ? 'is-active' : ''}`}
                    aria-label={uiTranslate("显示标尺")} aria-pressed={controls.showRulers} title={uiTranslate("显示标尺")}
                    disabled={!editable} onClick={() => controls.toggleRulers()}><Ruler theme="outline" size={18}/></button>
            {InspectorAction && <Suspense><InspectorAction/></Suspense>}
        </div>
    );
});
