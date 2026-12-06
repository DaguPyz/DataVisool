/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {animationPanel, basePanel, dataPanel, filterPanel, stylePanel, themePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {DesignerMode} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {BaseTextComponentProps, BaseTextComponentRef} from './BaseTextComponent.tsx';
import thumbnail from './base-text.webp';

const component: DesignerReactComponent<BaseTextComponentProps, BaseTextComponentRef> = {
    baseInfo: {
        compName: "基础文本",
        compKey: "BaseText",
        categorize: "info",
        width: 64,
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
                name: '基础文本',
                type: 'BaseText',
            },
            style: {
                color: '#a7a7a7',
                fontSize: 16,
                alignItems: 'center',
                justifyContent: 'center',
                strokeColor: '#ffffff',
                strokeWidth: 0,
                lineHeight: 1,
                letterSpacing: 0,
                textAlign: 'left'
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
                value: "基础文本"
            },
        };
    },
    loadView: () => import('./BaseTextComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./BaseTextConfig.tsx').then(({ BaseTextStyleConfig }) => ({default: BaseTextStyleConfig}))),
        dataPanel,
        basePanel,
        animationPanel,
        themePanel,
        filterPanel,
    ],
    viewProps: ({config, mode, commitText}) => ({...config, editable: mode === DesignerMode.EDIT, onEditBaseText: commitText}),
    editableText: true,
    changesData: true,
    createEffects: runtime => ({
        mounted() {
            if (runtime.mode === DesignerMode.EDIT && runtime.container) runtime.container.style.pointerEvents = 'auto';
        },
    }),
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
            compKey: "BaseText",
            compName: "基础文本",
            summary: "基础文本，用于展示静态文案、说明文字和标签信息。",
            featureTags: ["基础文本", "文本", "文案展示", "说明信息", "信息组件"],
            applicableScenes: ["说明文本", "标签展示", "文案排版", "内容说明"],
            capabilities: ["支持静态文案展示", "支持富文本排版", "支持标签说明"],
            constraints: [],
            aliases: ["Text"],
            categorize: "info",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    color?: string;
    fontSize?: number;
    fontWeight?: number;
    fontFamily?: string;
    alignItems?: string;
    justifyContent?: string;
    strokeWidth?: number;
    strokeColor?: string;
    letterSpacing?: number;
    lineHeight?: number;
    textAlign?: string;
    backgroundImage?: string;
    backgroundClip?: string;
    WebkitBackgroundClip?: string;
    WebkitTextFillColor?: string;
    cursor?: string;
}`.trim();
    },
};

export function createBaseTextPlugin(): Plugin {
    return {
        id: 'base-text',
        name: component.baseInfo.compName,
        description: '在画布中显示可配置内容与样式的文本。',
        logo: {type: 'icon', name: 'IconText'},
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
