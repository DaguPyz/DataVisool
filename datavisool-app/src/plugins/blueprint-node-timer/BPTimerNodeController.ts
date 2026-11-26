/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AnchorPointType, NodeInfoType} from "@datavisool/sdk/types";
import {AbstractBPNodeController} from '@/framework/blueprint/AbstractBPNodeController.ts';
import type {BPTimerNodeConfig, BlueprintNodeStartContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';


export default class BPTimerNodeController extends AbstractBPNodeController<BPTimerNodeConfig> {
    private timer?: ReturnType<typeof setInterval>;

    execute(): void {
        console.warn('The timer will not have input logic to execute');
    }

    start(context: BlueprintNodeStartContext): void {
        this.stop();
        const {interval = 5, loop = true} = this.config ?? {};
        // Existing graphs run at startup and once after the interval even when loop is off.
        context.emit('scheduledExecute', null);
        if (!context.isActive()) return;
        const clear = () => {
            clearInterval(timer);
            if (this.timer === timer) this.timer = undefined;
        };
        const timer = setInterval(() => {
            if (!context.isCurrent()) {
                clear();
                return;
            }
            if (!context.isActive()) return;
            context.emit('scheduledExecute', null);
            if (!loop) clear();
        }, interval * 1000);
        this.timer = timer;
    }

    stop(): void {
        clearInterval(this.timer);
        this.timer = undefined;
    }

    destroy(): void {
        this.stop();
        super.destroy();
    }

    getNodeInfo(nodeId: string): NodeInfoType | null {
        return {
            id: nodeId,
            name: "Timer",
            type: "BPTimerNode",
            input: [],
            output: [
                {
                    id: nodeId + ":scheduledExecute:" + AnchorPointType.OUTPUT,
                    name: "定时执行",
                    type: AnchorPointType.OUTPUT
                },
            ]
        };
    }


}
