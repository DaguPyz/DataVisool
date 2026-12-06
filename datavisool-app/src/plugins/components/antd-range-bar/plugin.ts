/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {animationPanel, dataPanel, mappingPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {G2PlotViewHandle} from '@/shared/components/g2plot/createG2PlotView.tsx';
import {g2PlotBehavior, g2PlotEvents} from '@/shared/components/g2plot/g2PlotBehavior.ts';
import {getBarThemePatch, type AntdBarProps} from '@/shared/components/g2plot/bar/theme.ts';
import thumbnail from './range-bar.webp';

const baseInfo = {
    compName: "Antd区间条形图",
    compKey: "AntdRangeBar",
    categorize: "chart",
    subCategorize: "bar",
};

const component: DesignerReactComponent<AntdBarProps, G2PlotViewHandle> = {
    ...g2PlotBehavior,
    baseInfo,
    thumbnail,
    events: g2PlotEvents,
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('@/shared/components/g2plot/bar/AntdBarCommonConfig.tsx').then(({AntdBarCommonStyleConfig}) => ({default: AntdBarCommonStyleConfig}))),
        dataPanel,
        mappingPanel(() => import('@/shared/components/g2plot/bar/AntdBarCommonConfig.tsx').then(({AntdBarFieldMapping}) => ({default: AntdBarFieldMapping}))),
        animationPanel,
    ],
    getThemePatch: getBarThemePatch,

    getAiFeatureInfo() {
        return {
            compKey: "AntdRangeBar",
            compName: "Antd区间条形图",
            summary: "Antd区间条形图，用于展示数值范围、起止区间和跨度比较。",
            featureTags: ["Antd区间条形图", "区间条形图", "区间展示", "范围分析", "横向范围", "数据可视化"],
            applicableScenes: ["价格区间", "工期范围", "跨度比较", "范围观察"],
            capabilities: ["支持起止区间表达", "支持横向范围比较", "支持跨度分析"],
            constraints: ["需要明确的起止值", "不适合单值指标"],
            aliases: ["Bar Chart", "Bar", "Range Bar"],
            categorize: "chart",
            subCategorize: "bar",
        };
    },

    getAiStylePromptTs() {
        return `export interface ComponentStyle {
  /** 数据列表或数据源内容。 */
  data?: Array<{
      /** 类型。 */
      type?: string;
      /** values 配置。 */
      values?: number[];
    }>;
  /** xField 配置。 */
  xField?: string;
  /** yField 配置。 */
  yField?: string;
  /** seriesField 配置。 */
  seriesField?: string;
  /** isRange 配置。 */
  isRange?: boolean;
  /** 颜色。 */
  color?: string[];
  /** 条形样式。 */
  barStyle?: {
    /** 半径/圆角。 */
    radius?: number;
  };
  /** X 轴配置。 */
  xAxis?: {
    /** 网格线配置。 */
    grid?: any;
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
    /** 轴线配置。 */
    line?: {
      /** style 配置。 */
      style?: {
        /** 描边/线条颜色。 */
        stroke?: string;
        /** 线宽。 */
        lineWidth?: number;
      };
    };
    /** 刻度线配置。 */
    tickLine?: any;
    /** 子刻度线配置。 */
    subTickLine?: any;
    /** 位置。 */
    position?: string;
    /** 标题配置。 */
    title?: any;
  };
  /** Y 轴配置。 */
  yAxis?: {
    /** 网格线配置。 */
    grid?: any;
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
    /** 轴线配置。 */
    line?: any;
    /** 刻度线配置。 */
    tickLine?: any;
    /** 子刻度线配置。 */
    subTickLine?: any;
    /** 位置。 */
    position?: string;
    /** 标题配置。 */
    title?: any;
  };
  /** 图例配置。 */
  legend?: {
    /** 位置。 */
    position?: string;
    /** 布局方向。 */
    layout?: string;
    /** itemName 配置。 */
    itemName?: {
      /** style 配置。 */
      style?: {
        /** 文字颜色。 */
        fill?: string;
        /** 字号。 */
        fontSize?: number;
      };
    };
    /** itemSpacing 配置。 */
    itemSpacing?: number;
  };
  /** 最大条宽。 */
  maxBarWidth?: number;
  /** 是否支持 CSS transform。 */
  supportCSSTransform?: boolean;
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
  /** 文本/标签配置。 */
  label?: {
    /** 位置。 */
    position?: string;
    /** style 配置。 */
    style?: {
      /** 文字颜色。 */
      fill?: string;
      /** 字号。 */
      fontSize?: number;
    };
  };
}`.trim();
    },

    createInitialConfig() {
        const data =  [
            {
                type: "sort1",
                values: [
                    16,
                    130
                ]
            },
            {
                type: "sort2",
                values: [
                    26,
                    135
                ]
            },
            {
                type: "sort3",
                values: [
                    36,
                    110
                ]
            },
            {
                type: "sort4",
                values: [
                    20,
                    110
                ]
            }
        ];
        return {
            base: {
                id: "",
                name: 'Antd区间条形图',
                type: 'AntdRangeBar',
            },
            style: {
                data: [
                    {
                        type: "sort1",
                        values: [
                            16,
                            130
                        ]
                    },
                    {
                        type: "sort2",
                        values: [
                            26,
                            135
                        ]
                    },
                    {
                        type: "sort3",
                        values: [
                            36,
                            110
                        ]
                    },
                    {
                        type: "sort4",
                        values: [
                            20,
                            110
                        ]
                    }
                ],
                xField: "values",
                yField: "type",
                seriesField: "type",
                isRange: true,
                color: [
                    "#2ea4ffff",
                    "#7cdaffff",
                    "#6cc2ffff"
                ],
                barStyle: {
                    radius: 5
                },
                xAxis: {
                    grid: null,
                    label: {
                        style: {
                            fill: "#ffffff",
                            fontSize: 14
                        }
                    },
                    line: {
                        style: {
                            stroke: "#b9b9b975",
                            lineWidth: 1
                        }
                    },
                    tickLine: null,
                    subTickLine: null,
                    position: "right",
                    title: null
                },
                yAxis: {
                    grid: null,
                    label: {
                        style: {
                            fill: "#ffffff",
                            fontSize: 14
                        }
                    },
                    line: null,
                    tickLine: null,
                    subTickLine: null,
                    position: "bottom",
                    title: null
                },
                legend: {
                    position: "top",
                    layout: "horizontal",
                    itemName: {
                        style: {
                            fill: "#ffffff",
                            fontSize: 14
                        }
                    },
                    itemSpacing: 2
                },
                maxBarWidth: 12,
                supportCSSTransform: true,
                animation: {
                    appear: {
                        animation: "scale-in-x",
                        duration: 3000
                    }
                },
                label: {
                    position: "top",
                    style: {
                        fill: "#cccccc",
                        fontSize: 10
                    }
                }
            },
            data: {
                sourceType: 'static',
                value: data
            },
        };
    },
};

export function createAntdRangeBarPlugin(): Plugin {
    return {
        id: 'antd-range-bar',
        name: baseInfo.compName,
        description: '用水平条形显示每个类别的两个数值端点及其区间。',
        logo: {type: 'icon', name: 'IconRangeBarChart'},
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
