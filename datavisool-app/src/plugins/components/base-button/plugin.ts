/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {DesignerFontOption} from '@datavisool/sdk/host';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ComponentBaseProps} from '@datavisool/sdk/types';
import type {Control} from '@datavisool/ui';
import thumbnail from './base-button.webp';

const baseInfo = {compName: '按钮', compKey: 'BaseButton', categorize: 'web', width: 140, height: 45};
const borderStyleOptions = [
    {label: '无边框', value: 'none'},
    {label: '实线', value: 'solid'},
    {label: '虚线', value: 'dashed'},
    {label: '点线', value: 'dotted'},
    {label: '双线', value: 'double'},
    {label: '三维凹槽', value: 'groove'},
    {label: '三维凸槽', value: 'ridge'},
    {label: '三维内嵌', value: 'inset'},
    {label: '三维外凸', value: 'outset'},
];

function styleGroup(label: string, fields: Control[]): Control {
    return {type: 'accordion', label, children: [{type: 'grid', key: 'style', children: fields}]};
}

function buildStyleSchema({style}: Readonly<ComponentBaseProps>, fontOptions: readonly DesignerFontOption[]): Control[] {
    return [
        styleGroup('基础', [
            {key: 'content', type: 'input', label: '内容', value: style?.content},
            {
                key: 'fontSize', type: 'number-input', label: '字号', value: style?.fontSize,
                config: {min: 1},
            },
            {
                key: 'fontWeight', type: 'number-input', label: '加粗', value: style?.fontWeight || 400,
                config: {min: 100, max: 900, step: 100},
            },
            {
                key: 'fontFamily', type: 'select', label: '字体', value: style?.fontFamily,
                config: {options: fontOptions},
            },
            {key: 'color', type: 'color-picker', label: '颜色', value: style?.color, config: {showText: true}},
            {
                key: 'backgroundColor', type: 'color-picker', label: '背景', value: style?.backgroundColor,
                config: {showText: true, modes: ['single', 'linear', 'radial']},
            },
            {
                key: 'borderRadius', type: 'number-input', label: '边框圆角', value: style?.borderRadius,
                config: {min: 0},
            },
            {
                key: 'borderWidth', type: 'number-input', label: '边框宽度', value: style?.borderWidth,
                config: {min: 0},
            },
            {
                key: 'borderColor', type: 'color-picker', label: '边框颜色', value: style?.borderColor,
                config: {showText: true},
            },
            {
                key: 'borderStyle', type: 'select', label: '边框样式', value: style?.borderStyle,
                config: {options: borderStyleOptions},
            },
        ]),
        styleGroup('悬浮', [
            {
                key: 'hoverBackgroundColor', type: 'color-picker', label: '背景', value: style?.hoverBackgroundColor,
                config: {showText: true, modes: ['single', 'linear', 'radial']},
            },
            {
                key: 'scannerColor', type: 'color-picker', label: '扫描颜色', value: style?.scannerColor,
                config: {showText: true},
            },
            {
                key: 'hoverShadow', type: 'color-picker', label: '悬浮阴影', value: style?.hoverShadow,
                config: {showText: true},
            },
            {key: 'speed', type: 'number-input', label: '扫描速度', value: style?.speed},
        ]),
    ];
}

export function createBaseButtonPlugin(): Plugin {
    return {
        id: 'base-button',
        version: '0.1.0',
        requires: [designerLayerRenderersKey],
        provides: [],
        activate(context) {
            const withdraw = context.get(designerLayerRenderersKey).registerReactComponent({
                baseInfo,
                thumbnail,
                createInitialConfig: () => ({
                    base: {id: '', name: baseInfo.compName, type: baseInfo.compKey},
                    style: {
                        content: '按钮',
                        color: '#FFFFFF',
                        fontSize: 16,
                        fontWeight: 500,
                        fontFamily: '"Poppins", "Roboto", "Helvetica Neue", Arial, sans-serif',
                        letterSpacing: 2,
                        backgroundColor: '#FD5D93',
                        borderRadius: 4,
                        borderWidth: 0,
                        borderColor: 'transparent',
                        borderStyle: 'solid',
                        speed: 0.3,
                        scannerColor: '#FFFFFF',
                        hoverShadow: 'rgba(253, 93, 147, 0.4)',
                        hoverBackgroundColor: '#EC250D',
                    },
                    filter: {
                        enable: false, blur: 0, brightness: 1, contrast: 1,
                        opacity: 1, saturate: 1, hueRotate: 0,
                    },
                    data: {sourceType: 'static', value: ''},
                }),
                loadView: () => import('./View.tsx'),
                loadStylePanel: async () => {
                    const {createStylePanel} = await import('@/shared/designer/createStylePanel.tsx');
                    return {default: createStylePanel(buildStyleSchema)};
                },
                events: [{id: 'click', name: '点击时'}],
                getThemePatch(config, {colors}) {
                    if (!config.style) return;
                    const style = {...config.style};
                    const {supplementSecond, supplementFirst, background, mainText} = colors;
                    if (style.color) style.color = mainText ?? '';
                    if (style.borderColor) style.borderColor = mainText ?? '';
                    if (style.backgroundColor) style.backgroundColor = background ?? '';
                    if (style.hoverBackgroundColor) style.hoverBackgroundColor = supplementFirst ?? '';
                    if (style.hoverShadow) style.hoverShadow = mainText ?? '';
                    if (style.scannerColor) style.scannerColor = supplementSecond ?? '';
                    return {style};
                },
                getAiFeatureInfo() {
                    return {
                        compKey: baseInfo.compKey,
                        compName: baseInfo.compName,
                        summary: '按钮，用于触发操作、提交动作或绑定交互事件。',
                        featureTags: ['按钮', '交互触发', '页面操作', '页面控件'],
                        applicableScenes: ['表单提交', '页面操作', '弹窗触发', '流程入口'],
                        capabilities: ['支持点击触发', '支持事件绑定', '支持操作入口'],
                        constraints: [],
                        aliases: ['Button'],
                        categorize: baseInfo.categorize,
                    };
                },
                getAiStylePromptTs() {
                    return `export interface ComponentStyle {
    content: string;
    color: string;
    fontSize: number;
    fontWeight: number;
    fontFamily: string;
    letterSpacing: number;
    backgroundColor: string;
    borderRadius: number;
    borderWidth: number;
    borderColor: string;
    borderStyle: string;
    speed: number;
    scannerColor: string;
    hoverShadow: string;
    hoverBackgroundColor: string;
}`;
                },
            });
            context.onStop({
                withdraw(scope) {
                    if (scope === 'plugin') return withdraw();
                },
            });
            // Application shutdown removes the UI first and can still be cancelled during stop preparation.
            context.onDispose(withdraw);
        },
    };
}
