/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {animationPanel, dataPanel, mappingPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {ShapeAttrs} from '@antv/g-base';
import type {ComponentBaseProps, IThemeItem} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {WritableRadarOptions} from '@/shared/components/g2plot/types';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {G2PlotViewHandle} from '@/shared/components/g2plot/createG2PlotView.tsx';
import {g2PlotBehavior, g2PlotEvents} from '@/shared/components/g2plot/g2PlotBehavior.ts';
import thumbnail from './radar.webp';

interface AntdRadarProps extends ComponentBaseProps {
    style?: WritableRadarOptions;
}

function getRadarThemePatch(config: Readonly<AntdRadarProps>, newTheme: IThemeItem): Partial<AntdRadarProps> | undefined {
    const {main, mainText, subText, supplementFirst, supplementSecond} = newTheme.colors;
    const styleConfig = cloneDeep(config.style ?? {});
    if ((styleConfig?.lineStyle as ShapeAttrs)?.stroke)
        (styleConfig!.lineStyle as ShapeAttrs).stroke = main;
    if ((styleConfig?.point?.style as ShapeAttrs)?.fill)
        (styleConfig!.point!.style as ShapeAttrs).fill = subText;
    if ((styleConfig?.point?.style as ShapeAttrs)?.stroke)
        (styleConfig!.point!.style as ShapeAttrs).stroke = supplementFirst;
    if ((styleConfig?.area?.style as ShapeAttrs)?.fill)
        (styleConfig!.area!.style as ShapeAttrs).fill = main;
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
    //y轴-文本
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.label?.style as ShapeAttrs)?.fill)
        (styleConfig!.yAxis!.label!.style as ShapeAttrs).fill = mainText;
    //y轴-标题
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.title as ShapeAttrs)?.fill)
        (styleConfig!.yAxis!.title!.style as ShapeAttrs).fill = mainText;
    //y轴-轴线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.line!.style as ShapeAttrs).stroke = supplementSecond;
    //y轴-网格线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.grid?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.grid!.line!.style as ShapeAttrs).stroke = subText;
    //y轴-刻度线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.tickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.tickLine!.style as ShapeAttrs).stroke = supplementFirst;
    //y轴-子刻度线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.subTickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.subTickLine!.style as ShapeAttrs).stroke = subText;
    return {style: styleConfig};
}

const baseInfo = {
    compName: "Antd雷达图",
    compKey: "AntdRadar",
    categorize: "chart",
    subCategorize: "radar",
};

const component: DesignerReactComponent<AntdRadarProps, G2PlotViewHandle> = {
    ...g2PlotBehavior,
    baseInfo,
    thumbnail,
    events: g2PlotEvents,
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./AntdRadarStyleConfig.tsx')),
        dataPanel,
        mappingPanel(() => import('./AntdRadarStyleConfig.tsx').then(({AntdRadarFieldMapping}) => ({default: AntdRadarFieldMapping}))),
        animationPanel,
    ],
    getThemePatch: getRadarThemePatch,

    getAiFeatureInfo() {
        return {
            compKey: "AntdRadar",
            compName: "Antd雷达图",
            summary: "Antd雷达图，用于展示多维指标对比和能力结构。",
            featureTags: ["Antd雷达图", "雷达图", "多维对比", "能力分析", "数据可视化"],
            applicableScenes: ["能力评估", "多指标比较", "画像分析", "结构对比"],
            capabilities: ["支持多维指标对比", "支持多系列对比", "支持维度结构展示"],
            constraints: ["更适合维度较少但需要横向比较的场景"],
            aliases: ["Radar Chart"],
            categorize: "chart",
            subCategorize: "radar",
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
  /** 半径/圆角。 */
  radius?: number;
  /** 是否平滑。 */
  smooth?: boolean;
  /** lineStyle 配置。 */
  lineStyle?: {
    /** 描边颜色。 */
    stroke?: string;
    /** 线宽。 */
    lineWidth?: number;
    /** 透明度。 */
    opacity?: number;
  };
  /** 数据点配置。 */
  point?: {
    /** size 配置。 */
    size?: number;
    /** shape 配置。 */
    shape?: string;
    /** style 配置。 */
    style?: {
      /** 填充颜色。 */
      fill?: string;
      /** 描边颜色。 */
      stroke?: string;
      /** 线宽。 */
      lineWidth?: number;
    };
  };
  /** area 配置。 */
  area?: {
    /** style 配置。 */
    style?: {
      /** 填充颜色。 */
      fill?: string;
      /** fillOpacity 配置。 */
      fillOpacity?: number;
    };
  };
  /** X 轴配置。 */
  xAxis?: {
    /** 轴线配置。 */
    line?: any;
    /** 刻度线配置。 */
    tickLine?: any;
    /** 网格线配置。 */
    grid?: {
      /** alignTick 配置。 */
      alignTick?: boolean;
      /** 线条配置。 */
      line?: {
        /** style 配置。 */
        style?: {
          /** 描边/线条颜色。 */
          stroke?: string;
          /** 线宽。 */
          lineWidth?: number;
        };
        /** 类型。 */
        type?: string;
      };
    };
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
  /** Y 轴配置。 */
  yAxis?: {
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
    /** 网格线配置。 */
    grid?: {
      /** alignTick 配置。 */
      alignTick?: boolean;
      /** 线条配置。 */
      line?: {
        /** style 配置。 */
        style?: {
          /** 描边/线条颜色。 */
          stroke?: string;
          /** 线宽。 */
          lineWidth?: number;
        };
        /** 类型。 */
        type?: string;
      };
    };
    /** 文本/标签配置。 */
    label?: {
      /** style 配置。 */
      style?: {
        /** 文字颜色。 */
        fill?: string;
      };
    };
    /** tickCount 配置。 */
    tickCount?: number;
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
            {
                name: "G2",
                star: 10371
            },
            {
                name: "G6",
                star: 7380
            },
            {
                name: "F2",
                star: 7414
            },
            {
                name: "L7",
                star: 2140
            },
            {
                name: "X6",
                star: 6601
            },
            {
                name: "AVA",
                star: 8851
            },
            {
                name: "G2Plot",
                star: 1626
            }
        ];
        return {
            base: {
                id: "",
                name: 'Antd雷达图',
                type: 'AntdRadar',
            },
            style: {
                data: data,
                xField: "name",
                yField: "star",
                radius: 1,
                smooth: true,
                lineStyle: {
                    stroke: "l(90) 0:#49a4ff 1:#ff70ff",
                    lineWidth: 2,
                    opacity: 0.5
                },
                point: {
                    size: 3,
                    shape: "circle",
                    style: {
                        fill: "l(90) 0:#248eff 1:#f36fff",
                        stroke: "#64d6ff",
                        lineWidth: 0
                    }
                },
                area: {
                    style: {
                        fill: "l(90) 0:#57a3ff 1:#c041ff",
                        fillOpacity: 0.6
                    }
                },
                xAxis: {
                    line: null,
                    tickLine: null,
                    grid: {
                        alignTick: true,
                        line: {
                            style: {
                                stroke: "#a2a2a2bb",
                                lineWidth: 1
                            },
                            type: "line"
                        }
                    },
                    label: {
                        style: {
                            fill: "#ffffff",
                            fontSize: 13
                        }
                    }
                },
                yAxis: {
                    line: {
                        style: {
                            stroke: "#595959",
                            lineWidth: 1
                        }
                    },
                    tickLine: null,
                    grid: {
                        alignTick: true,
                        line: {
                            style: {
                                stroke: "l(90) 0:#f9a5ff 1:#89c6ff",
                                lineWidth: 1
                            },
                            type: "line"
                        }
                    },
                    label: {
                        style: {
                            fill: "#ffffff"
                        }
                    },
                    tickCount: 3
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
                value: data
            },
        };
    },
};

export function createAntdRadarPlugin(): Plugin {
    return {
        id: 'antd-radar',
        name: baseInfo.compName,
        description: '用雷达图比较多个指标上的数值分布。',
        logo: {type: 'icon', name: 'IconRadarChart'},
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
