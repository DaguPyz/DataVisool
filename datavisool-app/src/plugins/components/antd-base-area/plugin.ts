/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {animationPanel, dataPanel, mappingPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {ShapeAttrs} from '@antv/g-base';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {AntdBaseAreaProps, AreaViewHandle} from './View.tsx';
import thumbnail from './base-area.webp';

const baseInfo = {compName: 'Antd基础面积图', compKey: 'AntdBaseArea', categorize: 'chart', subCategorize: 'area'};

function setColor(attributes: unknown, key: 'fill' | 'stroke', color: string | undefined) {
    if (attributes && typeof attributes === 'object') (attributes as ShapeAttrs)[key] = color;
}

const component: DesignerReactComponent<AntdBaseAreaProps, AreaViewHandle> = {
    baseInfo,
    thumbnail,
    events: [
        {id: 'dataChange', name: '数据变更时'},
        {id: 'globalClick', name: '点击整个组件时'},
        {id: 'elementClick', name: '点击图形数据元素时'},
        {id: 'legendClick', name: '点击图例时'},
        {id: 'elementNameClick', name: '点击图例名称时'},
        {id: 'axisLabelClick', name: '点击坐标文字时'},
    ],
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./AntdBaseAreaConfig.tsx').then(({AntdBaseAreaStyleConfig}) => ({default: AntdBaseAreaStyleConfig}))),
        dataPanel,
        mappingPanel(() => import('./AntdBaseAreaConfig.tsx').then(({AntdBaseAreaFieldMapping}) => ({default: AntdBaseAreaFieldMapping}))),
        animationPanel,
    ],
    viewProps: instance => ({readConfig: () => instance.config}),
    visibility: 'view',
    eventPayloads: {elementClick: payload => payload},
    normalizeConfig(config) {
        const data = config.data?.value;
        if (!Array.isArray(data) || config.style?.data === data) return config;
        return {...config, style: {...config.style, data}};
    },
    changesData({config, view, update}, data) {
        update({
            ...(config?.data && {data: {...config.data, value: data}}),
            style: {data},
        }, {reRender: false});
        view?.changeData(data);
    },
    getThemePatch(config, {colors}) {
        const style = cloneDeep(config.style ?? {});
        const {main, mainText, subText, supplementFirst, supplementSecond} = colors;
        if (style.color) style.color = main;
        if ((style.areaStyle as ShapeAttrs)?.fill) setColor(style.areaStyle, 'fill', main);
        setColor(style.point && style.point.style, 'fill', main);
        setColor(style.line && style.line.style, 'stroke', main);
        setColor(style.legend && style.legend.itemName?.style, 'fill', mainText);
        for (const axis of [style.xAxis, style.yAxis]) {
            if (!axis) continue;
            setColor(axis.label && axis.label.style, 'fill', subText);
            setColor(axis.title?.style, 'fill', mainText);
            setColor(axis.line?.style, 'stroke', supplementFirst);
            setColor(axis.grid?.line?.style, 'stroke', supplementFirst);
            setColor(axis.tickLine?.style, 'stroke', supplementSecond);
            setColor(axis.subTickLine?.style, 'stroke', supplementSecond);
        }
        return {style};
    },

    getAiFeatureInfo() {
        return {
            compKey: baseInfo.compKey,
            compName: baseInfo.compName,
            summary: "Antd基础面积图，用于展示趋势变化、累计走势和连续数据分布。",
            featureTags: ["Antd基础面积图", "基础面积图", "趋势分析", "连续数据", "累计展示", "数据可视化"],
            applicableScenes: ["趋势分析", "时间序列展示", "运营看板", "累计走势观察"],
            capabilities: ["支持平滑曲线", "支持面积填充", "支持点标记", "支持X/Y字段映射", "支持标签显示"],
            constraints: ["更适合连续数值型数据", "不适合离散分类过多的场景"],
            aliases: ["Area Chart", "Area"],
            categorize: "chart",
            subCategorize: "area",
        };
    },

    getAiStylePromptTs() {
        return `export interface ComponentStyle {
  /** 数据列表或数据源内容。 */
  data?: Array<{
      /** 名称。 */
      name?: string;
      /** 值。 */
      value?: number;
    }>;
  /** xField 配置。 */
  xField?: string;
  /** yField 配置。 */
  yField?: string;
  /** 文本/标签配置。 */
  label?: {
    /** 位置。 */
    position?: string;
    /** Y 偏移。 */
    offsetY?: any;
    /** style 配置。 */
    style?: {
      /** 文字颜色。 */
      fill?: string;
      /** 字号。 */
      fontSize?: number;
    };
  };
  /** 是否平滑。 */
  smooth?: boolean;
  /** 是否支持 CSS transform。 */
  supportCSSTransform?: boolean;
  /** isStack 配置。 */
  isStack?: boolean;
  /** startOnZero 配置。 */
  startOnZero?: boolean;
  /** 数据点配置。 */
  point?: {
    /** size 配置。 */
    size?: number;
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
  /** 线条配置。 */
  line?: {
    /** 颜色。 */
    color?: string;
    /** size 配置。 */
    size?: number;
  };
  /** 面积填充样式。 */
  areaStyle?: {
    /** fillOpacity 配置。 */
    fillOpacity?: number;
    /** 填充颜色。 */
    fill?: string;
  };
  /** X 轴配置。 */
  xAxis?: {
    /** range 配置。 */
    range?: number[];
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
    /** 标题配置。 */
    title?: any;
    /** 位置。 */
    position?: string;
  };
  /** Y 轴配置。 */
  yAxis?: {
    /** tickCount 配置。 */
    tickCount?: number;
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
                name: "Q1",
                value: 12
            },
            {
                name: "Q2",
                value: 30
            },
            {
                name: "Q3",
                value: 45
            },
            {
                name: "Q4",
                value: 60
            },
            {
                name: "Q5",
                value: 230
            },
            {
                name: "Q6",
                value: 84
            },
            {
                name: "Q7",
                value: 160
            },
            {
                name: "Q8",
                value: 76
            },
            {
                name: "Q9",
                value: 50
            },
            {
                name: "Q10",
                value: 48
            },
            {
                name: "Q11",
                value: 83
            },
            {
                name: "Q12",
                value: 75
            },
            {
                name: "Q13",
                value: 77
            },
            {
                name: "Q14",
                value: 82
            },
            {
                name: "Q15",
                value: 47
            },
            {
                name: "Q16",
                value: 86
            },
            {
                name: "Q17",
                value: 54
            },
            {
                name: "Q18",
                value: 45
            },
            {
                name: "Q19",
                value: 25
            },
            {
                name: "Q20",
                value: 22
            }
        ];
        return {
            base: {
                id: "",
                name: '基础面积图',
                type: 'AntdBaseArea',
            },
            style: {
                data: data,
                xField: "name",
                yField: "value",
                label: {
                    position: "top",
                    offsetY: -4,
                    style: {
                        fill: "#ffffff",
                        fontSize: 14
                    },
                },
                smooth: true,
                supportCSSTransform: true,
                isStack: false,
                isPercent: false,
                startOnZero: false,
                point: {
                    size: 0,
                    style: {
                        fill: "#205e9a",
                        stroke: "#ffffff",
                        lineWidth: 0
                    }
                },
                line: {
                    color: "r(0.5,0.5,1) 0.55:#00aaff 1:#004074",
                    size: 1.5
                },
                areaStyle: {
                    fillOpacity: 1,
                    fill: "l(90) 0:#016eb7 0.85:#0964a133"
                },
                xAxis: {
                    range: [0, 1],
                    grid: null,
                    label: {
                        style: {
                            fill: "#fff",
                            fontSize: 10
                        }
                    },
                    line: {
                        style: {
                            stroke: "#c7c7c76e",
                            lineWidth: 1
                        }
                    },
                    tickLine: null,
                    subTickLine: null,
                    title: null,
                    position: "bottom"
                },
                yAxis: {
                    tickCount: 3,
                    grid: null,
                    label: {
                        style: {
                            fill: "#fff",
                            fontSize: 10
                        }
                    },
                    line: null,
                    tickLine: null,
                    subTickLine: null,
                    title: null
                },
                legend: {
                    position: "right-top",
                    layout: "vertical",
                    itemName: {
                        style: {
                            fill: "#00f0ffff",
                            fontSize: 12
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
                value: data
            },
        };
    },
};

export function createAntdBaseAreaPlugin(): Plugin {
    return {
        id: 'antd-base-area',
        name: baseInfo.compName,
        description: '用填充区域显示单个数据系列随时间或类别的变化。',
        logo: {type: 'icon', name: 'IconAreaChart'},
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
