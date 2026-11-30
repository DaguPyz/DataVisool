/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractBPNodeController} from "@/framework/blueprint/AbstractBPNodeController.ts";
import {AnchorPointType, NodeInfoType} from "@datavisool/sdk/types";
import type {IBPTaskInfo} from "../../../../IBPTyps.ts";


export default class BPLayerNodeController extends AbstractBPNodeController<NodeInfoType, IBPTaskInfo> {


    execute({nodeId, apId, anchorType, host, task}: IBPTaskInfo, value: unknown): void {
        if (anchorType === AnchorPointType.INPUT) host.runLayerAction(nodeId, apId, value, task.index);
    }

    getConfig(): NodeInfoType | null {
        return this.config;
    }

    getNodeInfo(nodeId: string): NodeInfoType | null {
        return this.readSceneNodeInfo('BPLayerNode', nodeId);
    }


}
