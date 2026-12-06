/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {animationPanel, basePanel, filterPanel, stylePanel, themePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {BaseInputComponentProps, BaseInputComponentRef} from './BaseInputComponent.tsx';
import thumbnail from './base-input.webp';

const component: DesignerReactComponent<BaseInputComponentProps, BaseInputComponentRef> = {
    baseInfo: {
        compName: "输入框",
        compKey: "BaseInput",
        categorize: "web",
        width: 320,
        height: 26,
    },
    thumbnail,
    events: [
        {
            id: "click",
            name: "点击时",
        },
        {
            id: "valueChange",
            name: "值改变时",
        }
    ],
    createInitialConfig() {
        return {
            base: {
                id: "",
                name: '输入框',
                type: 'BaseInput',
            },
            style: {
                // 基本样式
                color: '#FFFFFF',
                fontSize: 14,
                fontWeight: 400,
                fontFamily: '"Poppins", sans-serif',

                // 背景与边框
                backgroundColor: '#27293D',
                borderRadius: 6,
                borderWidth: 0,
                borderColor: 'transparent',
                borderStyle: 'solid',

                // 交互状态
                backgroundColorHover: 'rgba(253, 93, 147, 0.1)',
                borderRadiusHover: 6,
                borderWidthHover: 1,
                borderColorHover: '#FD5D93',
            },
            filter: {
                enable: false,
                blur: 0,
                brightness: 1,
                contrast: 1,
                opacity: 1,
                saturate: 1,
                hueRotate: 0
            }
        };
    },
    loadView: () => import('./BaseInputComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./BaseInputConfig.tsx').then(({ BaseInputStyleConfig }) => ({default: BaseInputStyleConfig}))),
        basePanel,
        animationPanel,
        themePanel,
        filterPanel,
    ],
    viewProps: 'config',
    eventPayloads: {valueChange: value => value},
    getThemePatch(config, newTheme) {
        if (!newTheme || !config?.style) return;
        const styleConfig = cloneDeep(config?.style);
        const {colors: {supplementSecond, main, supplementFirst, background, mainText}} = newTheme;
        if (styleConfig?.color)
            styleConfig.color = mainText ?? '';
        if (styleConfig?.borderColor)
            styleConfig.borderColor = mainText ?? '';
        if (styleConfig?.backgroundColor)
            styleConfig.backgroundColor = background ?? '';
        if (styleConfig?.borderStyle)
            styleConfig.borderStyle = supplementFirst ?? '';
        if (styleConfig?.backgroundColorHover)
            styleConfig.backgroundColorHover = supplementSecond ?? '';
        if (styleConfig?.borderColorHover)
            styleConfig.borderColorHover = main ?? '';
        //重新渲染
        return {style: styleConfig};
    },
    getAiFeatureInfo() {
        return {
            compKey: "BaseInput",
            compName: "输入框",
            summary: "输入框，用于输入文本、数字或搜索条件。",
            featureTags: ["输入框", "文本输入", "表单控件", "页面控件"],
            applicableScenes: ["表单录入", "搜索条件", "信息编辑", "筛选输入"],
            capabilities: ["支持文本输入", "支持表单绑定", "支持校验提示"],
            constraints: [],
            aliases: ["Input", "Text Input"],
            categorize: "web",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    color?: string;
    fontSize?: number;
    fontWeight?: number;
    fontFamily?: string;
    backgroundColor?: string;
    borderRadius?: number;
    borderWidth?: number;
    borderColor?: string;
    borderStyle?: string;
    backgroundColorHover?: string;
    borderRadiusHover?: number;
    borderWidthHover?: number;
    borderColorHover?: string;
}`.trim();
    },
};

export function createBaseInputPlugin(): Plugin {
    return {
        id: 'base-input',
        name: component.baseInfo.compName,
        description: '在画布中提供文本输入，并把输入值交给交互逻辑。',
        logo: {type: 'icon', name: 'IconKeyboard'},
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
