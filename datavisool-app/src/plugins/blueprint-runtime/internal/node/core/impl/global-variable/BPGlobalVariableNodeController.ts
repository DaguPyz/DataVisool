/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractBPNodeController} from "@/framework/blueprint/AbstractBPNodeController.ts";
import type {BPGlobalVariableConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {AnchorPointType, NodeInfoType} from "@datavisool/sdk/types";
import type {IBPTaskInfo} from "../../../../IBPTyps.ts";


export default class BPGlobalVariableNodeController extends AbstractBPNodeController<BPGlobalVariableConfig, IBPTaskInfo> {


    execute({nodeId, anchorType, host}: IBPTaskInfo, value: unknown): void {
        if (anchorType === AnchorPointType.INPUT) host.writeVariable(nodeId, value);
    }

    getConfig(): BPGlobalVariableConfig | null {
        return this.config;
    }

    getNodeInfo(nodeId: string): NodeInfoType | null {
        return this.readSceneNodeInfo('BPGlobalVariableNode', nodeId);
    }


}
