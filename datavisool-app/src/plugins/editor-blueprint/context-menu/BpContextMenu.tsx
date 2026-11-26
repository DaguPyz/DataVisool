/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactElement} from 'react';
import {observer} from 'mobx-react';
import {Code, DeleteOne} from '@icon-park/react';
import {IdGenerate} from '@datavisool/sdk';
import type {IPoint} from '@datavisool/sdk/types';
import type {ContextMenuEntry, ContextMenuTrigger} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {openDevTools} from '@/util/DevToolsUtil.ts';
import {useEditorBlueprintSession} from '../session/EditorBlueprintSessionContext.tsx';
import {useBlueprintFunctionNodes} from '../node/BlueprintNodeRegistryContext.tsx';
import './BpContextMenu.less';

interface BlueprintMenuTarget {
    readonly pageId: string;
    readonly position: IPoint;
    readonly nodeIds: readonly string[];
    readonly lineIds: readonly string[];
}

const sameSelection = (current: readonly string[], previous: readonly string[]) =>
    current.length === previous.length && previous.every(id => current.includes(id));

const BpContextMenu = observer(({children}: {readonly children: ReactElement}) => {
    const session = useEditorBlueprintSession();
    const nodes = useBlueprintFunctionNodes();
    const uiTranslate = useDataVisoolUITranslate();
    const {ContextMenuWrapper} = session.contextMenus;

    const resolveContext = ({position, region}: ContextMenuTrigger): BlueprintMenuTarget | undefined => {
        const pageId = session.currentPageId;
        if (!pageId || !session.isActive()) return;
        const origin = (session.bpDragContentRef ?? region).getBoundingClientRect();
        const scale = session.canvasScale || 1;
        return {
            pageId,
            position: {x: (position[0] - origin.left) / scale, y: (position[1] - origin.top) / scale},
            nodeIds: [...session.selectedNodeIds],
            lineIds: [...session.selectedLines],
        };
    };

    const items = (target: BlueprintMenuTarget): readonly ContextMenuEntry<BlueprintMenuTarget>[] => {
        if (!session.isActive() || target.pageId !== session.currentPageId) return [];
        const menu: ContextMenuEntry<BlueprintMenuTarget>[] = nodes.map(({name, icon: Icon, type}) => ({
            id: type, label: name, icon: <Icon/>,
            onSelect: ({position}) => session.addBPNodeLayout({id: IdGenerate.generateId(), type, position}),
        }));
        if ((target.nodeIds.length || target.lineIds.length)
            && sameSelection(session.selectedNodeIds, target.nodeIds)
            && sameSelection(session.selectedLines, target.lineIds)) {
            menu.unshift({
                id: 'delete', label: uiTranslate('删除'), icon: <DeleteOne/>,
                className: 'context-menu-item-danger', onSelect: () => session.deleteSelection(),
            });
        }
        menu.push({
            id: 'devtools', label: uiTranslate('打开 DevTools'), icon: <Code/>,
            className: 'context-menu-item-separated', onSelect: openDevTools,
        });
        return menu;
    };

    return <ContextMenuWrapper<BlueprintMenuTarget>
        label={uiTranslate('蓝图操作')} className="bp-context-menu" width={190}
        scope={session.contextMenu} deferPointerOpen={session.rightButton.deferPointerOpen} disabled={!session.isActive()}
        items={items} resolveContext={resolveContext}>
        {children}
    </ContextMenuWrapper>;
});

export default BpContextMenu;
