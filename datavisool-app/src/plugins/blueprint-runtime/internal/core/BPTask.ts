/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {AnchorPointType} from '@datavisool/sdk/types';
import type {BlueprintRuntimeHost} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type BluePrintPageManager from '../manager/BluePrintPageManager.ts';

export default class BPTask {
    private executeCount = 0;

    constructor(
        private readonly pages: readonly BluePrintPageManager[],
        private readonly host: BlueprintRuntimeHost,
        readonly isActive: () => boolean,
        readonly index?: number,
    ) {}

    run(anchorId: string, value: unknown): void {
        if (!this.isActive()) return;
        if (this.executeCount > 10_000) {
            console.warn('蓝图单条路径执行次数超过限制，请检查循环连线。');
            return;
        }
        this.executeCount++;
        if (!anchorId || anchorId.split(':').length !== 3) return;
        for (const page of this.pages) {
            for (const next of page.bpAPMap[anchorId] ?? []) {
                if (!this.isActive()) return;
                const [nodeId, apId, anchorType] = next.split(':');
                const controller = page.bpNodeControllers[nodeId];
                if (!controller) {
                    console.warn('蓝图节点控制器不存在，跳过执行', {nodeId, apId, anchorType});
                    continue;
                }
                if (!controller.isEnabled()) continue;
                controller.execute({
                    nodeId,
                    apId,
                    anchorType: parseInt(anchorType) as AnchorPointType,
                    task: this,
                    host: this.host,
                }, value);
            }
        }
    }
}
