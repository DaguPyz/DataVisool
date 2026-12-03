/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {Fragment, Suspense} from 'react';
import {observer} from 'mobx-react';
import {useEditorLayout} from '@/shared/designer/EditorLayoutContext.ts';
import type {EditorToolbarItem} from '@datavisool/sdk/plugin/contracts/editorLayout';
import useToolbarMagnification from '@/shared/components/toolbar/useToolbarMagnification.ts';
import '@/shared/components/toolbar/WorkspaceControls.less';
import './WorkspaceToolbar.less';

export default observer(function WorkspaceToolbar() {
    const uiTranslate = useDataVisoolUITranslate();
    const items = useEditorLayout().readToolbarItems();
    const toolbarRef = useToolbarMagnification();
    const leading: EditorToolbarItem[] = [];
    const groups = new Map<string, {items: EditorToolbarItem[]; className?: string; divider?: string}>();
    for (const item of items) {
        if (item.position === 'leading') {
            leading.push(item);
            continue;
        }
        let group = groups.get(item.group);
        if (!group) {
            group = {items: [], className: item.groupClassName, divider: item.dividerClassName};
            groups.set(item.group, group);
        }
        group.items.push(item);
    }
    return <div ref={toolbarRef} className="workspace-toolbar-container" data-viewport-ui="" data-toolbar-magnification="">
        {leading.length > 0 && <div className="workspace-home-control">
            {leading.map(({id, View}) => <Suspense key={id}><View/></Suspense>)}
        </div>}
        <div className="workspace-toolbar" role="toolbar" aria-label={uiTranslate("画布工具")} data-workspace-toolbar="">
            {[...groups].map(([id, group], index) => <Fragment key={id}>
                {index > 0 && <span className={`workspace-toolbar-divider ${group.divider ?? ''}`} aria-hidden="true"/>}
                <div className={`workspace-toolbar-group ${group.className ?? ''}`}>
                    {group.items.map(({id, View}) => <Suspense key={id}><View/></Suspense>)}
                </div>
            </Fragment>)}
        </div>
    </div>;
});
