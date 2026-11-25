/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {EditorRegion} from '@datavisool/sdk/plugin/contracts/editorLayout';
import './FloatingEditorLayout.less';

/** Main-editor-only floating shell. The canvas stays in its own world layer. */
const FloatingEditorLayout = () => (
    <div className="designer-workspace-shell">
        <main className="designer-workspace-canvas"><div className="designer-workspace-canvas-content"><EditorRegion name="canvas"/></div></main>
        <header className="designer-workspace-header">
            <div><EditorRegion name="projectIdentity"/></div>
            <div className="designer-workspace-toolbar"><EditorRegion name="toolbar"/></div>
            <div><EditorRegion name="projectActions"/></div>
        </header>
        <div className="designer-workspace-dock"><EditorRegion name="dock"/></div>
        <div className="designer-workspace-inspector"><EditorRegion name="inspector"/></div>
        <div className="designer-workspace-footer">
            <div className="designer-workspace-footer-content">
                <div><EditorRegion name="editControls"/></div>
                <div className="designer-workspace-status"><EditorRegion name="projectStatus"/></div>
            </div>
            <div className="designer-workspace-zoom"><EditorRegion name="zoomControls"/></div>
        </div>
    </div>
);

export default FloatingEditorLayout;
