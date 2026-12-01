/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {observer} from 'mobx-react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/designerSession';
import type {EditorDockPanelProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {designerCatalogChangedKey} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import type {} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {IconPlusCircle, IconComponents} from '@datavisool/icons';
import {ComponentListStore} from './ComponentListStore.ts';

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
        requires: ['designerCatalog', 'designerSession', 'editorCanvas', 'editorLayout', 'i18n'],
        provides: [],
        activate(context) {
            const {designerCatalog, designerSession, editorCanvas, editorLayout} = context;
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
