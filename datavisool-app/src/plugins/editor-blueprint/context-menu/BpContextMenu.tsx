/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {observer} from "mobx-react";
import ContextMenu, {IContextMenuItem} from "@/framework/context-menu/ContextMenu.tsx";
import {Code, DeleteOne} from "@icon-park/react";
import {IdGenerate as idGenerate} from "@datavisool/sdk";
import {openDevTools} from "@/util/DevToolsUtil.ts";
import './BpContextMenu.less';
import {useEditorBlueprintSession} from '@/plugins/editor-blueprint/session/EditorBlueprintSessionContext.tsx';
import {useBlueprintFunctionNodes} from '../node/BlueprintNodeRegistryContext.tsx';

const addNewBPNode = (session: ReturnType<typeof useEditorBlueprintSession>, event: MouseEvent, nodeType: string) => {
    const contentPos = session.bpDragContentRef?.getBoundingClientRect();
    //计算节点生成位置
    const position = {
        x: (event.clientX - (contentPos?.x || 0)) / session.canvasScale,
        y: (event.clientY - (contentPos?.y || 0)) / session.canvasScale
    };
    session.addBPNodeLayout({
        id: idGenerate.generateId(),
        type: nodeType,
        position
    });
}

const devToolsMenuItem: IContextMenuItem = {
    name: '打开 DevTools',
    icon: Code,
    onClick: openDevTools,
    separated: true,
};

const buildBpMenu = (
    session: ReturnType<typeof useEditorBlueprintSession>,
    nodes: ReturnType<typeof useBlueprintFunctionNodes>,
): IContextMenuItem[] => {
    const bpMenuList = nodes.map(({name, icon, type}) => ({
        name,
        icon,
        onClick: (event: MouseEvent) => addNewBPNode(session, event, type),
    }));
    const {selectedNodeIds, selectedLines} = session;
    if (selectedNodeIds.length > 0 || selectedLines.length > 0) {
        return [{
            name: '删除',
            icon: DeleteOne,
            className: 'context-menu-item-danger',
            onPointerDown: () => {
                session.contextMenu.updateBpMenuVisible(false);
                session.deleteSelection();
            },
        }, ...bpMenuList, devToolsMenuItem];
    }
    return [...bpMenuList, devToolsMenuItem];
}

const BpContextMenu = observer(() => {
    const session = useEditorBlueprintSession();
    const nodes = useBlueprintFunctionNodes();

    return <ContextMenu
        menus={buildBpMenu(session, nodes)}
        visible={session.contextMenu.bpMenuVisible}
        position={session.contextMenu.position}
        className="bp-context-menu"
        width={190}
        itemHeight={38}
    />
})

export default BpContextMenu;
