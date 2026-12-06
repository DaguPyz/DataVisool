/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {DateTimeComponentProps, DateTimeComponentRef} from './DateTimeComponent.tsx';
import {FormatType} from './dateTimeFormat.ts';
import thumbnail from './date-time.webp';


const component: DesignerReactComponent<DateTimeComponentProps, DateTimeComponentRef> = {
    baseInfo: {
        compName: "当前时间",
        compKey: "DateTime",
        categorize: "info",
        subCategorize: "text",
        width: 320,
        height: 26,
    },
    thumbnail,
    events: [
        {
            id: "click",
            name: "点击时",
        }
    ],
    createInitialConfig() {
        return {
            base: {
                id: "",
                name: '当前时间',
                type: 'DateTime',
            },
            style: {
                fontSize: 16,
                fontWeight: 500,
                color: '#fff',
                fontFamily: 'Arial',
                alignItems: 'center',
                justifyContent: 'center',
                letterSpacing: '1',
                formatType: FormatType.CN
            },
            filter: {
                enable: false,
                blur: 0,
                brightness: 1,
                contrast: 1,
                opacity: 1,
                saturate: 1,
                hueRotate: 0
            },
        };
    },
    loadView: () => import('./DateTimeComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./DateTimeConfig.tsx').then(({ DateTimeConfig }) => ({default: DateTimeConfig}))),
    ],
    viewProps: 'config',
    visibility: 'view',
    getThemePatch(config, newTheme) {
        if (!newTheme) return;
        const styleConfig = cloneDeep(config?.style ?? {});
        const {colors: {main}} = newTheme;
        //图形
        if (styleConfig?.color)
            styleConfig.color = main;
        //重新渲染
        return {style: styleConfig};
    },
    getAiFeatureInfo() {
        return {
            compKey: "DateTime",
            compName: "当前时间",
            summary: "当前时间，用于展示实时时间、日期或时钟信息。",
            featureTags: ["当前时间", "时钟展示", "日期时间", "信息组件"],
            applicableScenes: ["时钟展示", "日期显示", "状态栏时间", "大屏时间组件"],
            capabilities: ["支持时间展示", "支持日期展示", "支持实时时钟"],
            constraints: [],
            aliases: ["Time", "Clock"],
            categorize: "info",
            subCategorize: "text",
        };
    },
    getAiStylePromptTs() {
        return `
export enum FormatType {
    DASH = '0',
    SLASH = '1',
    CN = '2',
}

export interface ComponentStyle {
    fontSize?: number;
    color?: string;
    fontFamily?: string;
    fontWeight?: number;
    alignItems?: string;
    justifyContent?: string;
    letterSpacing?: string;
    formatType?: FormatType;
}`.trim();
    },
};

export function createDateTimePlugin(): Plugin {
    return {
        id: 'date-time',
        name: component.baseInfo.compName,
        description: '在画布中显示按指定格式更新的当前日期和时间。',
        logo: {type: 'icon', name: 'IconClock'},
        category: 'component',
        version: '0.1.0',
        requires: [designerLayerRenderersKey],
        provides: [],
        activate(context) {
            const withdraw = context.get(designerLayerRenderersKey).registerReactComponent(component);
            context.onStop({
                withdraw(scope) {
                    if (scope === 'plugin') return withdraw();
                },
            });
            context.onDispose(withdraw);
        },
    };
}
