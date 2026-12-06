/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {dataPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {TextScrollerComponentProps, TextScrollerComponentRef} from './TextScrollerComponent.tsx';
import thumbnail from './text-scroller.webp';

const component: DesignerReactComponent<TextScrollerComponentProps, TextScrollerComponentRef> = {
    baseInfo: {
        compName: "文字弹幕",
        compKey: "TextScroller",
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
                name: '文字弹幕',
                type: 'TextScroller',
            },
            style: {
                speed: 0.1,
                fontSize: 16,
                fontWeight: 500,
                color: '#fff',
                fontFamily: 'Arial',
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
            data: {
                sourceType: 'static',
                value: '文字弹幕'
            }
        };
    },
    loadView: () => import('./TextScrollerComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./TextScrollerConfig.tsx').then(({ TextScrollerConfig }) => ({default: TextScrollerConfig}))),
        dataPanel,
    ],
    viewProps: 'config',
    changesData: true,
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
            compKey: "TextScroller",
            compName: "文字弹幕",
            summary: "文字弹幕，用于展示滚动公告、跑马灯和长文本提示。",
            featureTags: ["文字弹幕", "滚动文本", "公告展示", "信息组件"],
            applicableScenes: ["公告提醒", "长文本展示", "动态提示", "消息滚动"],
            capabilities: ["支持文本滚动", "支持公告提示", "支持长文本轮播"],
            constraints: [],
            aliases: ["Ticker", "Marquee"],
            categorize: "info",
            subCategorize: "text",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    speed?: number;
    fontSize?: number;
    color?: string;
    fontFamily?: string;
    fontWeight?: number;
    backgroundImage?: string;
    backgroundClip?: string;
    WebkitBackgroundClip?: string;
    WebkitTextFillColor?: string;
}`.trim();
    },
};

export function createTextScrollerPlugin(): Plugin {
    return {
        id: 'text-scroller',
        name: component.baseInfo.compName,
        description: '在画布中以滚动方式展示文本内容。',
        logo: {type: 'icon', name: 'IconAlignLeft'},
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
