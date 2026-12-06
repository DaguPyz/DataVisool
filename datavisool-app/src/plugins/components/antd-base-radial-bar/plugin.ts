/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {animationPanel, dataPanel, mappingPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {ShapeAttrs} from '@antv/g-base';
import type {ComponentBaseProps, IThemeItem} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {WritableRadialBarOptions} from '@/shared/components/g2plot/types';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {G2PlotViewHandle} from '@/shared/components/g2plot/createG2PlotView.tsx';
import {g2PlotBehavior, g2PlotEvents} from '@/shared/components/g2plot/g2PlotBehavior.ts';
import thumbnail from './base-radial-bar.webp';

interface AntdRadialBarProps extends ComponentBaseProps {
    style?: WritableRadialBarOptions;
}

function getRadialBarThemePatch(config: Readonly<AntdRadialBarProps>, newTheme: IThemeItem): Partial<AntdRadialBarProps> | undefined {
    if (!newTheme)
        return;
    const styleConfig = cloneDeep(config.style ?? {});
    const {colors: {main, background, mainText, supplementSecond, supplementFirst, subText}} = newTheme;
    //图形
    if (styleConfig?.color)
        styleConfig.color = [main!, mainText!, subText!, supplementFirst!, supplementSecond!, background!];
    //图例
    if ((styleConfig.legend) && (styleConfig.legend.itemName?.style as ShapeAttrs)?.fill)
        (styleConfig!.legend!.itemName!.style as ShapeAttrs).fill = mainText;
    //x轴-文本
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.label?.style as ShapeAttrs)?.fill)
        (styleConfig!.xAxis!.label!.style as ShapeAttrs).fill = mainText;
    //x轴-标题
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.title as ShapeAttrs)?.fill)
        (styleConfig!.xAxis!.title!.style as ShapeAttrs).fill = mainText;
    //x轴-轴线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.line!.style as ShapeAttrs).stroke = supplementSecond;
    //x轴-网格线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.grid?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.grid!.line!.style as ShapeAttrs).stroke = subText;
    //x轴-刻度线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.tickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.tickLine!.style as ShapeAttrs).stroke = supplementFirst;
    //x轴-子刻度线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.subTickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.subTickLine!.style as ShapeAttrs).stroke = subText;
    return {style: styleConfig};
}

const baseInfo = {
    compName: "Antd基础玉珏图",
    compKey: "AntdBaseRadialBar",
    categorize: "chart",
    subCategorize: 'radial'
};

const component: DesignerReactComponent<AntdRadialBarProps, G2PlotViewHandle> = {
    ...g2PlotBehavior,
    baseInfo,
    thumbnail,
    events: g2PlotEvents,
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./AntdBaseRadialBarStyleConfig.tsx')),
        dataPanel,
        mappingPanel(() => import('./AntdBaseRadialBarStyleConfig.tsx').then(({AntdRadialBarFieldMapping}) => ({default: AntdRadialBarFieldMapping}))),
        animationPanel,
    ],
    getThemePatch: getRadialBarThemePatch,

    getAiFeatureInfo() {
        return {
            compKey: "AntdBaseRadialBar",
            compName: "Antd基础玉珏图",
            summary: "Antd基础玉珏图，用于展示径向条形结构和环形指标对比。",
            featureTags: ["Antd基础玉珏图", "径向图", "环形指标", "径向条形", "数据可视化"],
            applicableScenes: ["环形指标展示", "径向对比", "状态监控", "可视化看板"],
            capabilities: ["支持径向布局", "支持环形/条形对比", "支持指标环展示"],
            constraints: ["更适合单组或少量指标对比"],
            aliases: ["Radial Bar", "Radial Chart"],
            categorize: "chart",
            subCategorize: "radial",
        };
    },

    getAiStylePromptTs() {
        return `export interface ComponentStyle {
  /** 数据列表或数据源内容。 */
  data?: Array<{
      /** 名称。 */
      name?: string;
      /** star 配置。 */
      star?: number;
    }>;
  /** xField 配置。 */
  xField?: string;
  /** yField 配置。 */
  yField?: string;
  /** maxAngle 配置。 */
  maxAngle?: number;
  /** 起始角度。 */
  startAngle?: any;
  /** 结束角度。 */
  endAngle?: number;
  /** 半径/圆角。 */
  radius?: number;
  /** 内半径。 */
  innerRadius?: number;
  /** colorField 配置。 */
  colorField?: string;
  /** 类型。 */
  type?: string;
  /** 是否支持 CSS transform。 */
  supportCSSTransform?: boolean;
  /** 最大条宽。 */
  maxBarWidth?: number;
  /** 颜色。 */
  color?: string[];
  /** 条形样式。 */
  barStyle?: {
    /** lineCap 配置。 */
    lineCap?: string;
  };
  /** X 轴配置。 */
  xAxis?: {
    /** 文本/标签配置。 */
    label?: {
      /** style 配置。 */
      style?: {
        /** 文字颜色。 */
        fill?: string;
        /** 字号。 */
        fontSize?: number;
      };
    };
  };
  /** 动画配置。 */
  animation?: {
    /** appear 配置。 */
    appear?: {
      /** 动画配置。 */
      animation?: string;
      /** duration 配置。 */
      duration?: number;
    };
  };
}`.trim();
    },

    createInitialConfig() {
        const data = [
            {name: 'X6', star: 297},
            {name: 'G', star: 506},
            {name: 'AVA', star: 805},
            {name: 'G2Plot', star: 1478},
            {name: 'L7', star: 2029},
            {name: 'G6', star: 7100},
            {name: 'F2', star: 7346},
            {name: 'G2', star: 10178},
        ];
        return {
            base: {
                id: "",
                name: 'Antd基础玉珏图',
                type: 'AntdBaseRadialBar',
            },
            style: {
                data,
                xField: "name",
                yField: "star",
                maxAngle: 270,
                startAngle: -1.5707963267948966,
                endAngle: 4.71238898038469,
                radius: 1,
                innerRadius: 0.1,
                colorField: "name",
                type: "",
                supportCSSTransform: true,
                maxBarWidth: 11,
                color: [
                    "l(90) 0:#3ea2ff 1:#007bff",
                    "l(90) 0:#a362ff 1:#c375ff"
                ],
                barStyle: {
                    lineCap: "round"
                },
                xAxis: {
                    label: {
                        style: {
                            fill: "#ffffff",
                            fontSize: 14
                        }
                    }
                },
                animation: {
                    appear: {
                        animation: "wave-in",
                        duration: 3000
                    }
                }
            },
            data: {
                sourceType: 'static',
                value: data,
            },
        };
    },
};

export function createAntdBaseRadialBarPlugin(): Plugin {
    return {
        id: 'antd-base-radial-bar',
        name: baseInfo.compName,
        description: '用径向条形比较各类别的数值。',
        logo: {type: 'icon', name: 'IconRadialBarChart'},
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
