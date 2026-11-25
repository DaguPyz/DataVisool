/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import '@datavisool/ui/style.css';
import '@/index.less';
import '@/theme/default.less';
import {Suspense} from 'react';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {EditorRegion, editorLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {startApplication} from '@/bootstrap/startApplication.ts';

const layoutId = 'editor.columns';

const compactToolbar: Plugin = {
    id: 'fixture-compact-toolbar', version: '0.1.0', requires: ['editorShell'], provides: [],
    activate(context) {
        const {editorShell} = context;
        const Toolbar = observer(() => {
            const QuickAdd = editorShell.readToolbarItems().find(item => item.id === 'canvas-quick-add')?.View;
            return <div role="toolbar" aria-label="精简工具栏">{QuickAdd && <Suspense><QuickAdd/></Suspense>}</div>;
        });
        context.onDispose(editorShell.registerView('toolbar', Toolbar, {
            pluginId: this.id, priority: 10, variant: 'compact',
        }));
    },
};

function ColumnLayout() {
    return (
        <div data-testid="editor-columns" style={{
            height: '100%', display: 'grid',
            gridTemplateRows: 'auto minmax(0, 1fr) auto', gridTemplateColumns: 'auto minmax(0, 1fr) auto',
        }}>
            <header style={{gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between'}}>
                <EditorRegion name="projectStatus"/>
                <EditorRegion name="toolbar"/>
                <EditorRegion name="projectActions"/>
            </header>
            <aside aria-label="Inspector column"><EditorRegion name="inspector"/></aside>
            <main style={{position: 'relative', minHeight: 0}}><EditorRegion name="canvas"/></main>
            <aside aria-label="Dock column"><EditorRegion name="dock"/></aside>
            <div style={{gridColumn: 'span 2'}}><EditorRegion name="editControls"/></div>
            <div><EditorRegion name="zoomControls"/></div>
        </div>
    );
}

const columns: Plugin = {
    id: 'fixture-editor-columns', version: '0.1.0', requires: ['layout'], provides: [],
    activate(context) {
        const candidate = context.layout.registerLayout({
            sceneId: 'editor', layoutId, pluginId: 'fixture-editor-columns', priority: 10,
            interfaceVersion: editorLayoutInterfaceVersion,
            create: () => ({api: {
                layoutId,
                regionRules: {
                    toolbar: ({priority, variant}) => variant === 'standard' ? priority + 20 : priority,
                },
                View: ColumnLayout,
            }}),
        });
        context.onDispose(candidate.dispose);
    },
};

void startApplication({
    layouts: {editor: new URLSearchParams(location.search).get('layout') ?? undefined},
    layoutPlugins: [columns, compactToolbar],
});
