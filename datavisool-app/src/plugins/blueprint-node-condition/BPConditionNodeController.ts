/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractBPNodeController} from '@/framework/blueprint/AbstractBPNodeController.ts';
import {AnchorPointType, type NodeInfoType} from "@datavisool/sdk/types";
import type {BPConditionNodeConfig, BlueprintNodeExecutionContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {SafeEvalUtil} from "@/util/SafeEvalUtil.ts";

export default class BPConditionNodeController extends AbstractBPNodeController<BPConditionNodeConfig> {

    // eslint-disable-next-line @typescript-eslint/ban-types
    private handler: Function | null = null;

    execute(context: BlueprintNodeExecutionContext, params: unknown): void {
        if (context.anchorType === AnchorPointType.OUTPUT)
            return;
        if (!this.handler) {
            if (!this.config?.handler)
                return;
            try {
                this.handler = SafeEvalUtil.run(this.config.handler);
            } catch (e) {
                console.error('解析条件函数错误，请检查你写条件判断函数');
                return;
            }
        }
        const result = this.handler!(params);
        context.emit(result ? 'satisfy' : 'unSatisfy', params);
    }

    getNodeInfo(nodeId?: string): NodeInfoType | null {
        return {
            id: nodeId,
            name: "条件判断",
            type: "BPConditionNode",
            input: [
                {
                    id: nodeId + ':judge:' + AnchorPointType.INPUT,
                    name: "判断",
                    type: AnchorPointType.INPUT
                }
            ],
            output: [
                {
                    id: nodeId + ":satisfy:" + AnchorPointType.OUTPUT,
                    name: "满足",
                    type: AnchorPointType.OUTPUT
                },
                {
                    id: nodeId + ':unSatisfy:' + AnchorPointType.OUTPUT,
                    name: "不满足",
                    type: AnchorPointType.OUTPUT
                }
            ]
        };
    }
}
