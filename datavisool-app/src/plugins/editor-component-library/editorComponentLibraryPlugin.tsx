/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {observer} from 'mobx-react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {EditorDockPanelProps} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import {AddOne, Components} from '@icon-park/react';
import {ComponentListStore} from './ComponentListStore.ts';

const ComponentLibraryOpenButton = ({onClick}: {onClick: () => void}) => {
    const uiTranslate = useDataVisoolUITranslate();
    return <button type="button" className="workspace-icon-button" aria-label={uiTranslate('打开组件库')} title={uiTranslate('组件库')}
                   onClick={onClick}>
        <AddOne theme="outline" size={19}/>
    </button>;
};

export function createEditorComponentLibraryPlugin(): Plugin {
    return {
        id: 'editor-component-library',
        version: '0.1.0',
        requires: ['designerCatalog', 'editorCanvas', 'editorShell'],
        provides: [],
        activate(context) {
            const {designerCatalog, editorCanvas, editorShell} = context;
            const componentListStore = new ComponentListStore();
            context.onStop({
                pause() { componentListStore.pause(); },
                cancel() { componentListStore.resume(); },
            });
            context.onDispose(() => componentListStore.dispose());
            context.onDispose(editorShell.registerToolbarItem({
                id: 'component-library-open', group: 'add', order: 20,
                View: observer(() => editorShell.hasDockPanel('components')
                    ? <ComponentLibraryOpenButton onClick={() => editorShell.openDockPanel('components', {toggle: true})}/>
                    : null),
            }));
            context.onDispose(editorShell.registerDockPanel({
                id: 'components', label: '组件库', icon: <Components theme="outline" size={20}/>, order: 10,
                Panel: lazy(async () => {
                    const [{ComponentList}, catalog] = await Promise.all([
                        import('./ComponentList.tsx'),
                        designerCatalog.prepare(),
                    ]);
                    return {default: ({onClose}: EditorDockPanelProps) => <ComponentList canvas={editorCanvas} catalog={catalog} store={componentListStore} onClose={onClose}/>};
                }),
            }));
        },
    };
}
