/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {lazy, useEffect, useState} from 'react';
import type {EditorHistoryService} from '@datavisool/sdk/plugin/contracts/editorHistory';
import type {DesignerBlueprintNodeRegistry} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {EditorBlueprintLayoutService} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import type {EditorLayoutService} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {ProjectDialogProps} from '@/shared/designer/createProjectDialog.tsx';
import type {ContextMenuService} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {BlueprintFooterControls, BlueprintHeaderControls, BlueprintLibrary} from './BlueprintWorkspaceControls.tsx';
import {EditorBlueprintSession} from './EditorBlueprintSession.ts';
import {EditorBlueprintSessionProvider} from './EditorBlueprintSessionContext.tsx';

const BPCanvas = lazy(() => import('../BPCanvas.tsx'));
const BPRight = lazy(() => import('../right/BPRight.tsx'));

interface Props extends ProjectDialogProps {
    readonly history: Pick<EditorHistoryService, 'recordChange'>;
    readonly editorLayout: Pick<EditorLayoutService, 'readView'>;
    readonly registry: DesignerBlueprintNodeRegistry;
    readonly contextMenus: ContextMenuService;
    readonly Layout: EditorBlueprintLayoutService['View'];
    readonly onSession: (next: EditorBlueprintSession | undefined, previous?: EditorBlueprintSession) => void;
}

export function EditorBlueprintOverlay({onClose, project, history, registry, contextMenus, onSession, editorLayout, Layout}: Props) {
    const uiTranslate = useDataVisoolUITranslate();
    const scene = project.editing?.readScene();
    const [session, setSession] = useState<EditorBlueprintSession>();

    useEffect(() => {
        if (!scene?.isActive()) { setSession(undefined); return; }
        const owned = new EditorBlueprintSession({scene, project, history, registry, contextMenus});
        setSession(owned);
        onSession(owned);
        return () => {
            onSession(undefined, owned);
            owned.dispose();
        };
    }, [scene, project, history, registry, contextMenus, onSession]);

    if (!scene) return <div role="alert">{uiTranslate("蓝图编辑器需要一个有效的编辑场景。")}</div>;
    if (!session || session.scene !== scene || !session.isActive()) return null;
    return <EditorBlueprintSessionProvider value={session}>
        <Layout projectId={project.getProjectId()} renderCanvas={onOpenConfig => <BPCanvas onOpenConfig={onOpenConfig}/>}
                renderHeader={props => <BlueprintHeaderControls {...props} editorLayout={editorLayout} onClose={onClose}/>}
                renderNodeLibrary={props => <BlueprintLibrary {...props} editorLayout={editorLayout}/>}
                renderNodeConfig={props => <BPRight {...props}/>}
                footer={<BlueprintFooterControls editorLayout={editorLayout}/>}
                onModalOpen={session.rightButton.close}/>
    </EditorBlueprintSessionProvider>;
}
