/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {observer} from 'mobx-react';
import {FullScreen, ZoomIn, ZoomOut} from '@icon-park/react';
import {useEffect, useRef, useState} from 'react';
import type {EditorCanvasControls} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import '@/shared/components/toolbar/WorkspaceControls.less';
import useToolbarMagnification from '@/shared/components/toolbar/useToolbarMagnification.ts';
import './WorkspaceZoomControls.less';

type ZoomControls = Pick<EditorCanvasControls, 'scale' | 'zoomBy' | 'setScale' | 'fitArtboard'>;

const WorkspaceZoomControls = observer(({controls}: {controls: ZoomControls}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const toolbarRef = useToolbarMagnification();
    const [draft, setDraft] = useState(String(Math.round(controls.scale * 100)));
    const [editing, setEditing] = useState(false);
    const cancelBlurCommit = useRef(false);
    const percent = Math.round(controls.scale * 100);

    useEffect(() => {
        if (!editing) setDraft(String(percent));
    }, [editing, percent]);

    const commit = () => {
        const value = Number(draft);
        if (Number.isFinite(value) && value > 0)
            controls.setScale(value / 100);
        else
            setDraft(String(percent));
        setEditing(false);
    };

    const handleBlur = () => {
        if (cancelBlurCommit.current) {
            cancelBlurCommit.current = false;
            setDraft(String(Math.round(controls.scale * 100)));
            setEditing(false);
            return;
        }
        commit();
    };

    return (
        <div ref={toolbarRef} className="workspace-zoom-controls" role="group" aria-label={uiTranslate("画布缩放")} data-viewport-ui="" data-toolbar-magnification="">
            <button type="button" className="workspace-icon-button" aria-label={uiTranslate("缩小画布")} title={uiTranslate("缩小")}
                    onClick={() => controls.zoomBy(1 / 1.2)}><ZoomOut theme="outline" size={18}/></button>
            <label className="workspace-zoom-value" title={uiTranslate("输入缩放百分比")}>
                <input
                    aria-label={uiTranslate("缩放百分比")}
                    inputMode="decimal"
                    value={editing ? draft : `${percent}%`}
                    onFocus={(event) => {
                        cancelBlurCommit.current = false;
                        setEditing(true);
                        setDraft(String(percent));
                        event.currentTarget.select();
                    }}
                    onChange={(event) => setDraft(event.target.value.replace(/%/g, ''))}
                    onBlur={handleBlur}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                        if (event.key === 'Escape') {
                            cancelBlurCommit.current = true;
                            setDraft(String(percent));
                            setEditing(false);
                            event.currentTarget.blur();
                        }
                    }}
                />
            </label>
            <button type="button" className="workspace-icon-button" aria-label={uiTranslate("放大画布")} title={uiTranslate("放大")}
                    onClick={() => controls.zoomBy(1.2)}><ZoomIn theme="outline" size={18}/></button>
            <span className="workspace-zoom-divider" aria-hidden="true"/>
            <button type="button" className="workspace-icon-button workspace-fit-button" aria-label={uiTranslate("适配画板")} title={uiTranslate("适配画板")}
                    onClick={() => controls.fitArtboard()}><FullScreen theme="outline" size={17}/><span>{uiTranslate("适配")}</span></button>
            <button type="button" className="workspace-icon-button workspace-reset-button" aria-label={uiTranslate("重置视图")} title={uiTranslate("重置视图为 100%")}
                    onClick={() => controls.setScale(1)}><span className="workspace-magnify-text">100%</span></button>
        </div>
    );
});

export default WorkspaceZoomControls;
