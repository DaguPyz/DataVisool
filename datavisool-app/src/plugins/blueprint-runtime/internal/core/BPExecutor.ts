/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {AnchorPointType} from '@datavisool/sdk/types';
import type {BPExecutor as ComponentEventExecutor} from '@datavisool/sdk/core';
import type {BlueprintRuntimeHost} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type BluePrintManager from '../manager/BluePrintManager.ts';
import BPTask from './BPTask.ts';

export default class BPExecutor implements ComponentEventExecutor {
    constructor(
        private readonly graph: BluePrintManager,
        private readonly host: BlueprintRuntimeHost,
        private readonly captureActivity: () => () => boolean,
    ) {}

    triggerComponentEvent(componentId: string, eventId: string, value: unknown, index?: number): void {
        const isActive = this.captureActivity();
        if (!isActive()) return;
        const task = new BPTask(this.graph.bpPageMangers, this.host, isActive, index);
        task.run(`${componentId}:${eventId}:${AnchorPointType.OUTPUT}`, value);
    }
}
