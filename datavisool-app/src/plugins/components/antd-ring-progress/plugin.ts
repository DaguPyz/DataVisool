/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {animationPanel, dataPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {StatisticText} from '@antv/g2plot';
import type {ComponentBaseProps, IThemeItem} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {CSSProperties} from 'react';
import type {WritableRingProgressOptions} from '@/shared/components/g2plot/types';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {G2PlotViewHandle} from '@/shared/components/g2plot/createG2PlotView.tsx';
import {g2PlotBehavior, basicG2PlotEvents} from '@/shared/components/g2plot/g2PlotBehavior.ts';
import thumbnail from './ring-progress.webp';

interface AntdRingProgressProps extends ComponentBaseProps {
    style?: WritableRingProgressOptions;
}

function getRingProgressThemePatch(config: Readonly<AntdRingProgressProps>, newTheme: IThemeItem): Partial<AntdRingProgressProps> | undefined {
    if (!newTheme) return;
    const styleConfig = cloneDeep(config.style ?? {});
    const {colors: {main, mainText, supplementFirst, subText}} = newTheme;
    //图形
    if (styleConfig?.color) {
        styleConfig.color = [main!, supplementFirst!];
    }
    //标题
    if ((styleConfig?.statistic) && (styleConfig?.statistic?.title) && (styleConfig.statistic.title as StatisticText).style)
        ((styleConfig!.statistic!.title as StatisticText).style as CSSProperties)!.color = mainText!;
    //内容
    if ((styleConfig?.statistic) && (styleConfig?.statistic?.content) && (styleConfig.statistic.content as StatisticText).style)
        ((styleConfig!.statistic!.content as StatisticText).style as CSSProperties)!.color = subText!;
    return {style: styleConfig};
}

const baseInfo = {
    compName: "Antd迷你环图",
    compKey: "AntdRingProgress",
    categorize: "chart",
    subCategorize: "progress",
};

const component: DesignerReactComponent<AntdRingProgressProps, G2PlotViewHandle> = {
    ...g2PlotBehavior,
    baseInfo,
    thumbnail,
    events: basicG2PlotEvents,
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./AntdRingProgressConfig.tsx').then(({AntdRingProgressStyleConfig}) => ({default: AntdRingProgressStyleConfig}))),
        dataPanel,
        animationPanel,
    ],
    changesData({config, view, update}, value) {
        const data = config?.data;
        if (data?.value) update({data: {...data, value}}, {reRender: false});
        view?.changeData(value);
        if (config?.style) update({style: {percent: value}}, {reRender: false});
    },
    getThemePatch: getRingProgressThemePatch,

    getAiFeatureInfo() {
        return {
            compKey: "AntdRingProgress",
            compName: "Antd迷你环图",
            summary: "Antd迷你环图，用于展示环形完成率和进度状态。",
            featureTags: ["Antd迷你环图", "环形进度", "完成率", "状态监控", "数据可视化"],
            applicableScenes: ["进度监控", "完成率展示", "指标状态", "仪表化看板"],
            capabilities: ["支持环形进度展示", "支持百分比表达", "支持中心文案展示"],
            constraints: ["适合单一进度值", "不适合复杂维度分析"],
            aliases: ["Ring Progress", "Progress Ring"],
            categorize: "chart",
            subCategorize: "progress",
        };
    },

    getAiStylePromptTs() {
        return `export interface ComponentStyle {
  /** 百分比配置。 */
  percent?: number;
  /** 颜色。 */
  color?: string[];
  /** 统计信息配置。 */
  statistic?: {
    /** 显示文案。 */
    content?: {
      /** style 配置。 */
      style?: {
        /** 填充颜色。 */
        fill?: string;
        /** 字号。 */
        fontSize?: string;
        /** 字重。 */
        fontWeight?: number;
        /** 颜色。 */
        color?: string;
      };
      /** Y 偏移。 */
      offsetY?: number;
      /** X 偏移。 */
      offsetX?: number;
    };
    /** 标题配置。 */
    title?: {
      /** style 配置。 */
      style?: {
        /** 字号。 */
        fontSize?: string;
        /** 字重。 */
        fontWeight?: number;
        /** 颜色。 */
        color?: string;
      };
      /** 显示文案。 */
      content?: string;
      /** Y 偏移。 */
      offsetY?: any;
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
  /** progressStyle 配置。 */
  progressStyle?: {
    /** 线宽。 */
    lineWidth?: number;
    /** 描边颜色。 */
    stroke?: string;
  };
}`.trim();
    },

    createInitialConfig() {
        return {
            base: {
                id: "",
                name: 'Antd迷你环图',
                type: 'AntdRingProgress',
            },
            style: {
                percent: 0.7,
                color: [
                    "l(140) 0:#9cd1ff 0.81:#0084ff",
                    "#a9a9a900"
                ],
                statistic: {
                    content: {
                        style: {
                            fill: "#fff",
                            fontSize: '21',
                            fontWeight: 500,
                            color: "#ffffff"
                        },
                        offsetY: 7,
                        offsetX: 0
                    },
                    title: {
                        style: {
                            fontSize: '15',
                            fontWeight: 500,
                            color: "#ffffff"
                        },
                        content: "指标1",
                        offsetY: -11
                    }
                },
                animation: {
                    appear: {
                        animation: "wave-in",
                        duration: 3000
                    }
                },
                progressStyle: {
                    lineWidth: 0,
                    stroke: "l(90) 0:#78cdff 1:#a481ff"
                }
            },
            data: {
                sourceType: 'static',
                value: 0.7,
            },
        };
    },
};

export function createAntdRingProgressPlugin(): Plugin {
    return {
        id: 'antd-ring-progress',
        name: baseInfo.compName,
        description: '用圆环的填充长度显示一个指标的完成进度。',
        logo: {type: 'icon', name: 'IconRingProgress'},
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
