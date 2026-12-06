/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {animationPanel, basePanel, filterPanel, stylePanel, themePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ComponentBaseProps} from '@datavisool/sdk/types';
import type {Control} from '@datavisool/ui';
import thumbnail from './base-color-block.webp';

const baseInfo = {compName: '基础色块', compKey: 'BaseColorBlock', categorize: 'ornament'};
const borderStyleOptions = [
    {label: '实线', value: 'solid'},
    {label: '虚线', value: 'dashed'},
    {label: '点线', value: 'dotted'},
    {label: '双线', value: 'double'},
    {label: '3D凹槽', value: 'groove'},
    {label: '3D垄状', value: 'ridge'},
    {label: '3D内嵌', value: 'inset'},
    {label: '3D外嵌', value: 'outset'},
    {label: '无边框', value: 'none'},
];

const component: DesignerReactComponent = {
    baseInfo,
    thumbnail,
    createInitialConfig: (): ComponentBaseProps => ({
        base: {id: '', name: baseInfo.compName, type: baseInfo.compKey},
        style: {
            background: '#009DFF33',
            borderRadius: 0,
            borderWidth: 0,
            borderColor: '#74747400',
            borderStyle: 'none',
        },
        filter: {
            enable: false, blur: 0, brightness: 1, contrast: 1,
            opacity: 1, saturate: 1, hueRotate: 0,
        },
    }),
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(async () => {
            const {createStylePanel} = await import('@/shared/designer/createStylePanel.tsx');
            return {default: createStylePanel(({style}) => ({
                key: 'style',
                type: 'grid',
                children: [
                    {
                        key: 'background', type: 'color-picker', label: '背景色', value: style?.background,
                        config: {showText: true, modes: ['single', 'linear', 'radial']},
                    },
                    {
                        key: 'borderWidth', type: 'number-input', label: '边框宽', value: style?.borderWidth,
                        config: {min: 0, max: 10, step: 1},
                    },
                    {
                        key: 'borderColor', type: 'color-picker', label: '边框色', value: style?.borderColor,
                        config: {showText: true},
                    },
                    {
                        key: 'borderStyle', type: 'select', label: '样式', value: style?.borderStyle,
                        config: {options: borderStyleOptions},
                    },
                    {
                        key: 'borderRadius', type: 'number-input', label: '圆角', value: style?.borderRadius,
                        config: {min: 0},
                    },
                ] satisfies Control[],
            }))};
        }),
        basePanel,
        animationPanel,
        themePanel,
        filterPanel,
    ],
    events: [{id: 'click', name: '点击时'}],
    getThemePatch(config, {colors}) {
        const style = {...config.style};
        if (style.background) style.background = colors.background;
        if (style.borderColor) style.borderColor = colors.mainText;
        return {style};
    },
    getAiFeatureInfo() {
        return {
            compKey: baseInfo.compKey,
            compName: baseInfo.compName,
            summary: '基础色块，用于纯色填充、视觉占位和色彩展示。',
            featureTags: ['基础色块', '色块', '纯色填充', '视觉占位', '装饰组件'],
            applicableScenes: ['背景填充', '颜色展示', '占位布局', '视觉装饰'],
            capabilities: ['支持纯色展示', '支持视觉占位', '支持背景填充'],
            constraints: [],
            aliases: ['Color Block'],
            categorize: baseInfo.categorize,
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    borderRadius?: number;
    borderWidth?: number;
    borderColor?: string;
    borderStyle?: string;
    background?: string;
}`;
    },
};

export function createBaseColorBlockPlugin(): Plugin {
    return {
        id: 'base-color-block',
        name: baseInfo.compName,
        description: '用可设置样式的色块作为画布背景或区块。',
        logo: {type: 'icon', name: 'IconSwatches'},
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
