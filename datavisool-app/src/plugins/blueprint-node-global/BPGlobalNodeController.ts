/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractBPNodeController} from '@/framework/blueprint/AbstractBPNodeController.ts';
import type {BlueprintNodeStartContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {AnchorPointType, NodeInfoType} from "@datavisool/sdk/types";


export default class BPGlobalNodeController extends AbstractBPNodeController<NodeInfoType> {


    execute(): void {}

    start(context: BlueprintNodeStartContext): void {
        context.emit('allLoaded', null);
    }

    getNodeInfo(nodeId: string): NodeInfoType | null {
        return {
            id: nodeId,
            name: "全局节点",
            type: "BPGlobal",
            input: [],
            output: [
                {
                    id: nodeId + ":allLoaded:" + AnchorPointType.OUTPUT,
                    name: "所有组件加载完成时",
                    type: AnchorPointType.OUTPUT
                },
            ]
        };
    }


}
