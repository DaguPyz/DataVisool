/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import BPTask from "@/plugins/designer-runtime/internal/designer/blueprint/core/BPTask.ts";
import {AnchorPointType} from "@datavisool/sdk/types";
import DesignerManager from "@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts";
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
    //当前执行环境的manager
    designerManager: DesignerManager;
}

export interface RuntimeBlueprintNodeController {
    execute(taskInfo: IBPTaskInfo, value: unknown): void;
    isEnabled(): boolean;
    start?(context: BlueprintNodeStartContext): void;
    stop?(): void;
    destroy(): void;
}
