/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense, useMemo} from 'react';
import {observer} from 'mobx-react';
import {Loading} from '@datavisool/ui';
import {EditorRegionsContext, type EditorLayoutApi, type EditorLayoutHostProps, type EditorLayoutService,
    type EditorRegionName, type EditorRegionProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {EditorLayoutContext, useEditorLayout} from '@/shared/designer/EditorLayoutContext.ts';
import './styles/EditorLayoutHost.less';

interface Props extends EditorLayoutHostProps {
    readonly implementation: EditorLayoutApi;
    readonly service: EditorLayoutService;
}

const RegisteredRegion = observer(({name, ...props}: EditorRegionProps & {name: EditorRegionName}) => {
    const View = useEditorLayout().readView(name);
    return View ? <Suspense><View {...props}/></Suspense> : null;
});

const FloatingDockPanels = observer(() => {
    const layout = useEditorLayout();
    return <>{layout.readDockPanels().filter(panel => panel.presentation === 'floating').map(({id, Panel}) =>
        <Suspense key={id}>
            <Panel open={layout.isDockPanelOpen(id)} onClose={() => {
                if (layout.isDockPanelOpen(id)) layout.closeDockPanel();
            }}/>
        </Suspense>
    )}</>;
});

export default observer(function EditorLayoutHost({project, saveThrottled, implementation, service}: Props) {
    const scopedService = useMemo((): EditorLayoutService => ({
        ...service,
        readView: (slot, current = implementation) => service.readView(slot, current),
    }), [service, implementation]);
    const Shortcuts = service.readView('shortcuts');
    const LayerSearch = service.readView('layerSearch');
    return (
        <EditorLayoutContext.Provider value={scopedService}>
            <div className={'datavisool-designer datavisool-designer-main-editor'} style={{height: '100%', overflow: 'hidden'}}>
                <div className="designer-layout-host">
                    <Suspense fallback={<Loading/>}>
                        <EditorRegionsContext.Provider value={name =>
                            <RegisteredRegion name={name} project={project} getCanvasInsets={implementation.getCanvasInsets}/>}>
                            <implementation.View project={project}/>
                        </EditorRegionsContext.Provider>
                    </Suspense>
                    <FloatingDockPanels/>
                </div>
                {Shortcuts && <Suspense><Shortcuts saveThrottled={saveThrottled}/></Suspense>}
                {LayerSearch && <Suspense><LayerSearch/></Suspense>}
            </div>
        </EditorLayoutContext.Provider>
    );
});
