/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import React, {useEffect, useState} from 'react';
import './BPNodeContainer.less';
import type {BPNodeLayoutType, NodeInfoType} from '@datavisool/sdk/types';
import type {EditorBlueprintNodeController} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {useBlueprintNodeRegistry} from './BlueprintNodeRegistryContext.tsx';
import {builtInNodePresentations} from './BlueprintNodeDefinitions.ts';
import BPNode from './BPNode.tsx';
import {normalizeBlueprintNodeConfig} from '@/plugins/editor-blueprint/util/BlueprintNodeUIUtil.ts';
import {useEditorBlueprintSession} from '../session/EditorBlueprintSessionContext.tsx';

export interface BPNodeContainerProps {
    layout: BPNodeLayoutType;
    connectedAnchors: ReadonlySet<string>;
    onOpenConfig(): void;
}

export const BPNodeContainer: React.FC<BPNodeContainerProps> = React.memo(({layout, connectedAnchors, onOpenConfig}) => {
    const registry = useBlueprintNodeRegistry();
    const [controller, setController] = useState<EditorBlueprintNodeController | null>(null);
    const session = useEditorBlueprintSession();
    const pageId = session.currentPageManager?.pageId;
    const {position, id, type} = layout;
    const definition = type ? registry.get(type) : undefined;
    const presentation = definition?.editor ?? (type ? builtInNodePresentations[type] : undefined);

    useEffect(() => {
        const page = session.currentPageManager;
        if (!id || !page || page.pageId !== pageId || !session.isActive() || !definition)
            return;

        const nodeController = definition.createController(undefined, session.scene.blueprintNodeMetadata);
        const config = normalizeBlueprintNodeConfig(
            page.bpNodeConfigMap?.[id] ?? nodeController.getNodeInfo(id),
        ) as NodeInfoType | null;
        if (!config) {
            session.destroyController(nodeController);
            return;
        }
        nodeController.update(config);
        session.setControllerConfig(id, config);
        session.registerController(id, nodeController);
        setController(nodeController);

        return () => {
            if (session.currPageNodeControllers[id] === nodeController)
                session.unregisterController(id, nodeController);
            else
                session.destroyController(nodeController);
        };
    }, [definition, id, pageId, session]);

    useEffect(() => {
        if (controller) session.scheduleLineRender();
    }, [controller, session]);

    return (
        <div className="bp-node-container" data-nid={id}
             onDoubleClick={() => {
                 session.rightStore.setActiveNode(id ?? null);
                 onOpenConfig();
             }}
             style={{transform: `translate(${position?.x ?? 0}px,${position?.y ?? 0}px)`}}>
            {controller && presentation && <BPNode controller={controller} connectedAnchors={connectedAnchors} icon={presentation.icon}
                                                    titleBgColor={presentation.color}
                                                    editableTitle={presentation.editableTitle}/>} 
        </div>
    );
});
