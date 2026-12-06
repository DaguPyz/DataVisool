/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {basePanel, filterPanel, stylePanel, themePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {FourAngleGlowProps, FourAngleGlowBorderRef} from './FourAngleGlowBorder.tsx';
import thumbnail from './four-angle-glow-border.webp';



const component: DesignerReactComponent<FourAngleGlowProps, FourAngleGlowBorderRef> = {
    baseInfo: {
        compName: "四角辉光边框",
        compKey: "FourAngleGlowBorder",
        categorize: "ornament",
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
                name: '基础色块',
                type: 'FourAngleGlowBorder',
            },
            style: {
                color: '#34e4ff',
                width: 2,
                radius: 4,
                length: 10,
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
    loadView: () => import('./FourAngleGlowBorder.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./FourAngleGlowBorderConfig.tsx').then(({ FourAngleGlowBorderConfig }) => ({default: FourAngleGlowBorderConfig}))),
        basePanel,
        filterPanel,
        themePanel,
    ],
    viewProps: 'config',
    updateView(view, config) { view.updateConfig(config.style!); },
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
            compKey: "FourAngleGlowBorder",
            compName: "四角辉光边框",
            summary: "四角辉光边框，用于突出区域范围和增强赛博风装饰效果。",
            featureTags: ["四角辉光边框", "装饰边框", "辉光效果", "视觉强调", "装饰组件"],
            applicableScenes: ["区域高亮", "卡片装饰", "赛博风界面", "重点区域强调"],
            capabilities: ["支持边框高亮", "支持发光装饰", "支持区域强调"],
            constraints: [],
            aliases: ["Glow Border", "Border"],
            categorize: "ornament",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    /**
     * 边框线条宽度。
     * 影响四角辉光线段的粗细和边框存在感。
     */
    width?: number;
    /**
     * 单边角光长度。
     * 决定每个角落的发光线段延伸距离，数值越大角光越长。
     */
    length?: number;
    /**
     * 辉光颜色。
     * 用于控制边框发光的主色调，通常会和整体主题色保持一致。
     */
    color?: string;
    /**
     * 圆角半径。
     * 决定边框角部弧度，影响四角辉光和容器轮廓的贴合程度。
     */
    radius?: number;
}`.trim();
    },
};

export function createFourAngleGlowBorderPlugin(): Plugin {
    return {
        id: 'four-angle-glow-border',
        name: component.baseInfo.compName,
        description: '为画布区块绘制四角发光边框。',
        logo: {type: 'icon', name: 'IconMaximize'},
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
