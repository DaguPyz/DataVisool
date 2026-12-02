/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {observer} from 'mobx-react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerSessionKey} from '@datavisool/sdk/plugin/contracts/designerSession';
import {editorLayoutKey, type EditorDockPanelProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {designerCatalogKey, designerCatalogChangedKey} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import type {} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {IconPlusCircle, IconComponents} from '@datavisool/icons';
import {ComponentListStore} from './ComponentListStore.ts';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

const ComponentLibraryOpenButton = ({onClick}: {onClick: () => void}) => {
    const uiTranslate = useDataVisoolUITranslate();
    return <button type="button" className="workspace-icon-button" aria-label={uiTranslate('打开组件库')} title={uiTranslate('组件库')}
                   onClick={onClick}>
        <IconPlusCircle size={19}/>
    </button>;
};

export function createEditorComponentLibraryPlugin(): Plugin {
    return {
        id: 'editor-component-library',
        version: '0.1.0',
        requires: [designerCatalogKey, designerSessionKey, editorCanvasKey, editorLayoutKey, i18nKey],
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
            context.onDispose(editorLayout.registerToolbarItem({
                id: 'component-library-open', group: 'add', order: 20,
                View: observer(() => editorLayout.hasDockPanel('components')
                    ? <ComponentLibraryOpenButton onClick={() => editorLayout.openDockPanel('components', {toggle: true})}/>
                    : null),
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
