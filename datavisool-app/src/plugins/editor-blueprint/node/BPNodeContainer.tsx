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
    onOpenConfig(): void;
}

export const BPNodeContainer: React.FC<BPNodeContainerProps> = React.memo(({layout, onOpenConfig}) => {
    const registry = useBlueprintNodeRegistry();
    const [controller, setController] = useState<EditorBlueprintNodeController | null>(null);
    const session = useEditorBlueprintSession();
    const manager = session;
    const pageManager = session.currentPageManager;
    const {position, id, type} = layout;
    const definition = type ? registry.get(type) : undefined;
    const presentation = definition?.editor ?? (type ? builtInNodePresentations[type] : undefined);

    useEffect(() => {
        if (!id || !pageManager || !manager.isActive() || !definition)
            return;

        const nodeController = definition.createController(undefined, session.scene.blueprintNodeMetadata);
        const config = normalizeBlueprintNodeConfig(
            pageManager.bpNodeConfigMap?.[id] ?? nodeController.getNodeInfo(id),
        ) as NodeInfoType | null;
        if (!config) {
            manager.destroyController(nodeController);
            return;
        }
        const {bpAPMap = {}} = pageManager;
        [...(config.input ?? []), ...(config.output ?? [])].forEach(anchor => {
            const anchorId = anchor.id!;
            if (bpAPMap[anchorId] !== undefined) {
                anchor.used = true;
                return;
            }
            anchor.used = Object.values(bpAPMap).some(value => Array.isArray(value)
                ? value.includes(anchorId)
                : value === anchorId);
        });

        nodeController.update(config);
        manager.setControllerConfig(id, config);
        manager.registerController(id, nodeController);
        setController(nodeController);

        return () => {
            if (manager.currPageNodeControllers[id] === nodeController)
                manager.unregisterController(id, nodeController);
            else
                manager.destroyController(nodeController);
        };
    }, [definition, id, manager, pageManager?.pageId]);

    return (
        <div className="bp-node-container" data-nid={id}
             onDoubleClick={() => {
                 session.rightStore.setActiveNode(id ?? null);
                 onOpenConfig();
             }}
             style={{transform: `translate(${position?.x ?? 0}px,${position?.y ?? 0}px)`}}>
            {controller && presentation && <BPNode controller={controller} icon={presentation.icon}
                                                    titleBgColor={presentation.color}
                                                    editableTitle={presentation.editableTitle}/>} 
        </div>
    );
});
