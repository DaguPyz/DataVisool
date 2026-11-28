/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {observer} from 'mobx-react';
import type {EditorBlueprintHeaderLayoutProps, EditorBlueprintLibraryLayoutProps} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import type {EditorLayoutService, EditorViews} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {useBlueprintFunctionNodes} from '../node/BlueprintNodeRegistryContext.tsx';
import {useEditorBlueprintSession} from './EditorBlueprintSessionContext.tsx';

type ViewSource = {readonly editorLayout: Pick<EditorLayoutService, 'readView'>};

export const BlueprintHeaderControls = observer(({
    editorLayout, onClose, ...layout
}: ViewSource & EditorBlueprintHeaderLayoutProps & {onClose(): void}) => {
    const session = useEditorBlueprintSession();
    const Title = editorLayout.readView('blueprintPageTitle');
    const Actions = editorLayout.readView('blueprintActions');
    if (!Title && !Actions) return null;

    const page = session.currentPageManager;
    const activeNode = session.rightStore.activeNode;
    const canOpenConfig = Boolean(activeNode && page?.bpNodeLayoutMap?.[activeNode] && session.currPageNodeControllers[activeNode]);
    const returnToEditor = () => {
        if (!session.isActive()) return;
        onClose();
        session.setCanvasTranslate({x: 0, y: 0});
        session.setCanvasScale(1);
    };

    return <div className="bp-header" data-bp-ui>
        {Title && <Title pageName={page?.pageName}/>}
        {Actions && <Actions {...layout} canOpenConfig={canOpenConfig} onReturn={returnToEditor}/>}
    </div>;
});

export const BlueprintLibrary = observer(({editorLayout, ...layout}: ViewSource & EditorBlueprintLibraryLayoutProps) => {
    const session = useEditorBlueprintSession();
    const functionNodes = useBlueprintFunctionNodes();
    const Library = editorLayout.readView('blueprintNodeLibrary');
    if (!Library) return null;

    const readLayerNodes = () => {
        const used = session.usedNodeIds;
        return Object.entries(session.readLayerConfigs()).map(([key, layer]) => {
            const id = layer.id ?? key;
            return {id, name: layer.name, used: used.has(id)};
        });
    };
    const readVariableNodes = () => {
        const used = session.usedNodeIds;
        return session.readGlobalVariables().flatMap(({id, key}) =>
            id ? [{id, name: key, used: used.has(id)}] : []);
    };

    return <Library {...layout} readLayerNodes={readLayerNodes} readVariableNodes={readVariableNodes}
                    functionNodes={functionNodes.map(({type, name, icon, libraryIcon}) => ({type, name, icon, libraryIcon}))}
                    canDropAt={session.canDropNodeAt} dropNode={session.dropNodeAt}/>;
});

const BlueprintPageTabs = observer(({View}: {readonly View: EditorViews['blueprintPageTabs']}) => {
    const session = useEditorBlueprintSession();
    const pages = session.bpPageMangers.map(({pageId, pageName}) => ({pageId, pageName}));
    return <View pages={pages} activePageId={session.currentPageManager?.pageId ?? null}
                 selectPage={pageId => { if (session.isActive()) session.loadBpPageContent(pageId); }}
                 addPage={() => session.addNewPage() ? session.bpPageMangers.at(-1)?.pageId : undefined}
                 renamePage={(id, name) => session.renamePage(id, name)}
                 deletePage={id => session.deletePage(id)}/>;
});

const BlueprintZoom = observer(({View}: {readonly View: EditorViews['blueprintZoomControls']}) => {
    const session = useEditorBlueprintSession();
    const controller = session.viewportController;
    const canUseViewport = () => session.isActive() && session.viewportController === controller;
    const viewport = controller && {
        zoomBy: (factor: number) => { if (canUseViewport()) controller.zoomBy(factor); },
        setScale: (scale: number) => { if (canUseViewport()) controller.setScale(scale); },
        fitAll: () => { if (canUseViewport()) controller.fitAll(); },
    };
    return <View scale={session.canvasScale} viewport={viewport}/>;
});

export const BlueprintFooterControls = observer(({editorLayout}: ViewSource) => {
    const Tabs = editorLayout.readView('blueprintPageTabs');
    const Zoom = editorLayout.readView('blueprintZoomControls');
    if (!Tabs && !Zoom) return null;

    return <div className="bp-footer" data-bp-ui>
        {Tabs && <BlueprintPageTabs View={Tabs}/>}
        {Zoom && <BlueprintZoom View={Zoom}/>}
    </div>;
});
