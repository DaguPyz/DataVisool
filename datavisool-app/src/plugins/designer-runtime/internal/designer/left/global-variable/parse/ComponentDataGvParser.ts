/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {AbstractDesignerController} from "@datavisool/sdk/core";
import type {RegisteredDataSourceConfig} from '@datavisool/sdk/plugin/contracts/dataSources';
import type DesignerManager from "@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts";

class ComponentDataGvParser {
    /** Use an explicitly supplied loop/project owner before the legacy environment fallback. */
    private getManager(manager?: DesignerManager): DesignerManager {
        return manager ?? (window.DATAVISOOL_ENV.currentManager as DesignerManager);
    }

    /**
     * 解除组件数据配置与全局变量的绑定
     * @param componentIds 组件id列表
     */
    public unbindFromGv(componentIds: string[], manager?: DesignerManager): void {
        const currentManager = this.getManager(manager);
        const {globalVariableInstance} = currentManager.globalVariableManager
        if (!componentIds || componentIds?.length === 0 || !globalVariableInstance)
            return;
        Object.values(globalVariableInstance).forEach((gv) => {
            componentIds.forEach((componentId) => {
                if (gv.bindTarget.includes(componentId))
                    gv.bindTarget = gv.bindTarget.filter(id => id !== componentId);
            })
        })
    }

    public bindConfigToGvById(componentIds: string[], manager?: DesignerManager): void {
        const currentManager = this.getManager(manager);
        if (!currentManager.layerManager?.controllers || !componentIds || componentIds?.length === 0)
            return;
        componentIds.forEach((componentId) => {
            const controller = currentManager.layerManager?.controllers![componentId];
            if (controller)
                this.bindConfigToGv(controller, currentManager);
        })
    }


    /**
     * 组件数据配置绑定到全局变量
     */
    public bindConfigToGv(controller: AbstractDesignerController, manager?: DesignerManager): string[] {
        const owner = this.getManager(manager);
        const {globalVariableInstance} = owner.globalVariableManager;
        if (!controller?.getConfig()?.data || !globalVariableInstance)
            return [];
        const {base: {id: componentId}, data: dataConfig} = controller.getConfig();
        const gvs = Object.values(globalVariableInstance);
        if (!gvs.length) return [];
        const config = dataConfig as RegisteredDataSourceConfig;
        const sources = owner.runtimeContext.dataSources;
        const source = config.sourceType ? sources.getSource(config.sourceType) : undefined;
        const candidates = config.sourceType ? (source ? [source] : []) : sources.listSources();
        const variablesByKey = new Map(gvs.map(variable => [variable.key, variable]));
        const boundVariables = candidates.flatMap(candidate => {
            const references = candidate.readVariableReferences?.(config);
            if (!references) return [];
            return [
                ...(references.ids ?? []).map(id => globalVariableInstance[id]),
                ...(references.keys ?? []).map(key => variablesByKey.get(key)),
            ].flatMap(variable => {
                const id = variable?.getGlobalVariable().id;
                return variable && id ? [{id, variable}] : [];
            });
        });
        this.unbindFromGv([componentId], owner);
        for (const {variable} of boundVariables) {
            if (!variable.bindTarget.includes(componentId)) variable.bindTarget.push(componentId);
        }
        return boundVariables.map(({id}) => id);
    }
}

const componentDataGvParser = new ComponentDataGvParser();
export default componentDataGvParser;
