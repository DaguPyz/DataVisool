/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {AbstractBPNodeController} from '@datavisool/sdk/core';
import type {DesignerBlueprintNodeMetadataContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {NodeInfoType} from '@datavisool/sdk/types';
import type {IBPTaskInfo} from '../../IBPTyps.ts';

export abstract class SceneBPNodeController<C extends NodeInfoType = NodeInfoType> extends AbstractBPNodeController<C, IBPTaskInfo> {
    constructor(config?: C, private metadataContext?: DesignerBlueprintNodeMetadataContext) {
        super(config);
    }

    protected readSceneNodeInfo(type: 'BPLayerNode' | 'BPGlobalVariableNode', nodeId: string): NodeInfoType | null {
        const context = this.metadataContext;
        if (!context?.isActive()) return null;
        return context.readNodeInfo(type, nodeId);
    }

    public override destroy(): void {
        this.metadataContext = undefined;
        super.destroy();
    }
}
