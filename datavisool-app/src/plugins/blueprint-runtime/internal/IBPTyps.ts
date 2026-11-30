/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type BPTask from "./core/BPTask.ts";
import {AnchorPointType} from "@datavisool/sdk/types";
import type {BlueprintRuntimeHost} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {BlueprintNodeStartContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export interface IBPTaskInfo {
    //蓝图锚点id
    apId: string;
    //蓝图节点id
    nodeId: string;
    //蓝图锚点类型
    anchorType: AnchorPointType;
    //当前任务
    task: BPTask;
    host: BlueprintRuntimeHost;
}

export interface RuntimeBlueprintNodeController {
    execute(taskInfo: IBPTaskInfo, value: unknown): void;
    isEnabled(): boolean;
    start?(context: BlueprintNodeStartContext): void;
    stop?(): void;
    destroy(): void;
}
