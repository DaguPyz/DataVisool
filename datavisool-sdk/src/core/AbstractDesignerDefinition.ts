/*
 * Copyright © 2023–2026 xiaopujun. All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractDefinition} from "./AbstractDefinition.ts";
import AbstractController from "./AbstractController.ts";
import AbstractDesignerController, {type DesignerController} from "./AbstractDesignerController.ts";
import {IconData, IconPalette} from "@datavisool/icons";
import type {MenuInfo, MenuToConfigMappingType} from "./ComponentTypes.js";
import type {ComponentAiFeatureInfo, EventInfo} from "../types.js";

export interface ActionInfo {
    name: string;
    id: string;
    handler(controller: DesignerController, params?: any): void;
}

export type DesignerDefinition = Omit<AbstractDesignerDefinition, 'getController'> & {
    getController?: AbstractDesignerDefinition['getController'];
};

export function getDefaultDesignerAiFeatureInfo(
    definition: Pick<DesignerDefinition, 'getBaseInfo' | 'getMenuList' | 'getActionList' | 'getEventList'>,
    normalize = normalizeAiTextList,
): ComponentAiFeatureInfo {
    const base = definition.getBaseInfo();
    return {
        compKey: base.compKey,
        compName: base.compName,
        summary: `${base.compName}组件。`,
        featureTags: normalize([
            base.compName, base.categorize, base.subCategorize, base.source,
            ...definition.getMenuList().map(item => item.name),
        ]),
        applicableScenes: [],
        capabilities: normalize([
            ...definition.getActionList().map(item => item.name),
            ...definition.getEventList().map(item => item.name),
        ]),
        aliases: [],
        categorize: base.categorize,
        subCategorize: base.subCategorize,
        source: base.source,
        version: base.version,
    };
}

function normalizeAiTextList(values: Array<string | null | undefined>): string[] {
    return Array.from(new Set(values.map(item => item?.trim()).filter((item): item is string => Boolean(item))));
}

export function getDefaultDesignerMenus(): Array<MenuInfo> {
    return [
        {
            icon: IconPalette,
            name: '样式',
            key: 'style',
        },
        {
            icon: IconData,
            name: '数据',
            key: 'data',
        }
    ];
}

export function getDefaultDesignerEvents(): EventInfo[] {
    return [
        {
            id: "loaded",
            name: "组件加载完成时",
        }
    ];
}

export function getDefaultDesignerActions(): ActionInfo[] {
    return [
        {
            name: "显示",
            id: "show",
            handler: (controller: DesignerController) => {
                controller.setVisible(true);
            }
        },
        {
            name: "隐藏",
            id: "hide",
            handler: (controller: DesignerController) => {
                controller.setVisible(false);
            }
        },
        {
            name: "更新组件样式",
            id: "updateConfig",
            handler: (controller: DesignerController, params?: object) => {
                controller.update(params);
            }
        },
        {
            name: "更新组件数据",
            id: "updateData",
            handler: (controller: DesignerController, params?: object) => {
                controller.changeData(params);
            }
        },
        {
            name: "切换状态",
            id: "toggleStatus",
            handler: (controller: DesignerController, statusId?: string) => {
                if (!statusId)
                    return;
                const status = controller.config.status[statusId];
                if (!status)
                    return;
                controller.update(status.config);
            }
        }
    ];
}

export default abstract class AbstractDesignerDefinition<C extends AbstractController = AbstractDesignerController, P = any> extends AbstractDefinition<C, P> {

    getAiFeatureInfo(): ComponentAiFeatureInfo {
        return getDefaultDesignerAiFeatureInfo(this, values => this.normalizeAiTextList(values));
    }

    getAiStylePromptTs(): string {
        return "";
    }

    protected normalizeAiTextList(values: Array<string | null | undefined>): string[] {
        return normalizeAiTextList(values);
    }

    getMenuList(): Array<MenuInfo> {
        return getDefaultDesignerMenus();
    }

    getMenuToConfigContentMap(): MenuToConfigMappingType {
        return {};
    }

    /**
     * 返回当前组件能触发的事件列表, 在蓝图图层节点中使用
     */
    getEventList(): EventInfo[] {
        return getDefaultDesignerEvents();
    }

    /**
     * 返回当前组件能接受的动作列表，在蓝图图层节点中使用。可据此实现对组件的操作
     */
    getActionList(): ActionInfo[] {
        return getDefaultDesignerActions();
    }
}
