/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import '@datavisool/ui/style.css';
import '@/index.less';
import {Suspense} from 'react';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {EditorRegion, editorLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {blueprintLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {startApplication} from '@/bootstrap/startApplication.ts';

const layoutId = 'editor.columns';

const compactToolbar: Plugin = {
    id: 'fixture-compact-toolbar', version: '0.1.0', requires: ['editorLayout'], provides: [],
    activate(context) {
        const {editorLayout} = context;
        const Toolbar = observer(() => {
            const items = editorLayout.readToolbarItems().filter(({id}) =>
                id === 'canvas-quick-add-text' || id === 'canvas-quick-add-color-block' || id === 'project.global-filter');
            return <div role="toolbar" aria-label="精简工具栏">
                {items.map(({id, View}) => <Suspense key={id}><View/></Suspense>)}
            </div>;
        });
        context.onDispose(editorLayout.registerView('toolbar', Toolbar, {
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
    id: 'fixture-editor-columns', version: '0.1.0', requires: ['editorLayout'], provides: [],
    activate(context) {
        const candidate = context.editorLayout.registerLayout({
            layoutId, pluginId: 'fixture-editor-columns', priority: 10,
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

const blueprint: Plugin = {
    id: 'fixture-blueprint', version: '0.1.0', requires: ['layout'], provides: [],
    activate(context) {
        context.onDispose(context.layout.registerLayout({
            sceneId: 'blueprint', layoutId: 'blueprint.compact', pluginId: this.id, interfaceVersion: blueprintLayoutInterfaceVersion,
            priority: 0, create: () => ({api: {layoutId: 'blueprint.compact', View: ({renderHeader}) =>
                <section data-testid="compact-blueprint">{renderHeader({configVisible: false, onToggleConfig() {}})}</section>}}),
        }).dispose);
    },
};

void startApplication({
    layouts: {
        editor: ({projectId}) => projectId === 'floating-project' ? 'editor.floating' :
            new URLSearchParams(location.search).get('layout') ?? layoutId,
        blueprint: ({projectId}) => projectId === 'floating-project' ? 'blueprint.compact' : 'blueprint.workspace',
    },
    layoutPlugins: [columns, compactToolbar, blueprint],
});
