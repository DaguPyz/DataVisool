/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractBPNodeController} from '@/framework/blueprint/AbstractBPNodeController.ts';
import type {BPVisibleNodeConfig, BlueprintNodeExecutionContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

import {AnchorPointType, NodeInfoType} from "@datavisool/sdk/types";


export default class BPVisibleNodeController extends AbstractBPNodeController<BPVisibleNodeConfig> {


    execute({scene}: BlueprintNodeExecutionContext, params: unknown): void {
        if (!params)
            return;
        const {nodeIds} = this.config?.nodeConfig ?? {};
        nodeIds?.forEach(nodeId => scene.setLayerVisible(nodeId, false));
        const visibleIds = typeof params === 'string' ? [params] : params;
        if (Array.isArray(visibleIds))
            visibleIds.forEach(nodeId => scene.setLayerVisible(nodeId, true));
    }

    getNodeInfo(nodeId: string): NodeInfoType | null {
        return {
            id: nodeId,
            name: "显示隐藏",
            type: "BPVisibleNode",
            input: [
                {
                    id: nodeId + ':changeVisible:' + AnchorPointType.INPUT,
                    name: "切换显隐",
                    type: AnchorPointType.INPUT
                }
            ],
            output: []
        };
    }


}
