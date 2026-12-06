/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerSessionKey} from '@datavisool/sdk/plugin/contracts/designerSession';
import {editorLayoutKey, type EditorDockPanelProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {designerCatalogKey, designerCatalogChangedKey} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import type {} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {IconPlusCircle, IconComponents} from '@datavisool/icons';
import {ComponentListStore} from './ComponentListStore.ts';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createEditorComponentLibraryPlugin(): Plugin {
    return {
        id: 'editor-component-library',
        name: '组件库',
        description: '在编辑器中浏览可用组件并将其添加到画布。',
        logo: {type: 'icon', name: 'IconComponents'},
        category: 'editor',
        version: '0.1.0',
        requires: [designerCatalogKey, designerSessionKey, editorCanvasKey, editorLayoutKey, i18nKey],
        runtimeRequires: [editorToolbarKey],
        provides: [],
        activate(context) {
            const designerCatalog = context.get(designerCatalogKey);
            const designerSession = context.get(designerSessionKey);
            const editorCanvas = context.get(editorCanvasKey);
            const editorLayout = context.get(editorLayoutKey);
            const componentListStore = new ComponentListStore();
            const hasEditingScene = () => componentListStore.isAccepting && designerSession.readEditingScene()?.isActive();
            let refreshing: Promise<void> | undefined;
            const refreshCatalog = () => {
                if (!hasEditingScene()) return;
                refreshing ??= Promise.all([import('./ComponentCategorize.ts'), designerCatalog.prepare()])
                    .then(([{createComponentCategories}, catalog]) => {
                        if (!hasEditingScene()) return;
                        componentListStore.setCategoryLists(createComponentCategories(catalog.listCustomCategories()));
                        if (editorLayout.isDockPanelOpen('components')) componentListStore.updateComponents(catalog.listComponents());
                    }).finally(() => { refreshing = undefined; });
                return refreshing;
            };
            context.onDispose(context.on(designerCatalogChangedKey, () => {
                void refreshCatalog()?.catch(error => console.error('刷新组件目录失败', error));
            }));
            context.onStop({
                pause() { componentListStore.pause(); },
                cancel() { componentListStore.resume(); },
            });
            context.onDispose(() => componentListStore.dispose());
            context.onRuntimeService(editorToolbarKey, toolbar => toolbar.registerButton({
                id: 'component-library-open', group: 'add', order: 20,
                label: '打开组件库',
                title: '组件库',
                icon: <IconPlusCircle size={19}/>,
                isVisible: () => editorLayout.hasDockPanel('components'),
                onClick: () => editorLayout.openDockPanel('components', {toggle: true}),
            }));
            context.onDispose(editorLayout.registerDockPanel({
                id: 'components', label: '组件库', icon: <IconComponents size={20}/>, order: 10,
                Panel: lazy(async () => {
                    const [{ComponentList}, catalog] = await Promise.all([
                        import('./ComponentList.tsx'),
                        designerCatalog.prepare(),
                    ]);
                    if (!componentListStore.categoryLists) await refreshCatalog();
                    return {default: ({onClose}: EditorDockPanelProps) => <ComponentList canvas={editorCanvas} catalog={catalog} store={componentListStore} onClose={onClose}/>};
                }),
            }));
        },
    };
}
