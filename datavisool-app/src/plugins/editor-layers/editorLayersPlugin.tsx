/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorCanvasKey, editorLayerUiEventKey, editorSelectionChangedKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {editorInspectorChangedKey} from '@datavisool/sdk/plugin/contracts/editorInspector';
import {designerWorkspaceChangedKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerCatalogKey} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {IconLayers} from '@datavisool/icons';
import {EditorLayersState} from './EditorLayersState.ts';
import {createLayerConsumer} from './LayerConsumer.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createEditorLayersPlugin(): Plugin {
    return {
        id: 'editor-layers',
        name: '图层面板',
        description: '显示画布的图层结构，并提供选择、排序等操作。',
        logo: {type: 'icon', name: 'IconLayers'},
        category: 'editor',
        version: '0.1.0',
        requires: [globalMessageKey, editorCanvasKey, designerCatalogKey, editorLayoutKey, i18nKey],
        runtimeRequires: [editorShortcutsKey],
        provides: [],
        activate(context) {
            const editorCanvas = context.get(editorCanvasKey);
            const editorLayout = context.get(editorLayoutKey);
            const designerCatalog = context.get(designerCatalogKey);
            let active = true;
            const state = new EditorLayersState();
            const consumer = createLayerConsumer(editorCanvas, state);
            const {prepareLayerDomain} = consumer;
            context.onStop({
                pause: state.pause,
                cancel: state.resume,
            });

            context.onDispose(() => {
                active = false;
                consumer.dispose();
                state.dispose();
            });
            const toggleLayerSearch = () => {
                if (active && state.isAccepting()) state.toggleSearch();
            };
            context.onRuntimeService(editorShortcutsKey, shortcuts => shortcuts.registerHandler(SHORTCUT_ACTION_IDS.SEARCH_LAYER, toggleLayerSearch));
            context.onDispose(context.on(designerWorkspaceChangedKey, () => state.resetScene()));
            context.onDispose(context.on(editorSelectionChangedKey, () => state.refresh()));
            context.onDispose(context.on(editorLayerUiEventKey, event => state.acceptUiEvent(event)));
            context.onDispose(context.on(editorInspectorChangedKey, event => {
                if (event.sceneVersion === state.readSceneVersion()
                    && (event.kind === 'layers-updated' || event.kind === 'targets-deleted')) state.refresh();
            }));
            context.onDispose(editorLayout.registerDockPanel({
                id: 'layer-list', label: '图层', icon: <IconLayers size={20}/>, order: 30,
                Panel: lazy(async () => {
                    const {default: LayerList} = await import('./LayerList.tsx');
                    return {default: props => <LayerList {...props} canvas={consumer.canvas} state={state} prepareLayerDomain={prepareLayerDomain}/>};
                }),
            }));
            context.onDispose(editorLayout.registerView('layerSearch', lazy(async () => {
                const [{default: SearchLayer}, catalog] = await Promise.all([
                    import('./search-layer/SearchLayer.tsx'), designerCatalog.prepare(),
                ]);
                return {default: () => <SearchLayer canvas={consumer.canvas} state={state} catalog={catalog} prepareLayerDomain={prepareLayerDomain}/>};
            })));
        },
    };
}
