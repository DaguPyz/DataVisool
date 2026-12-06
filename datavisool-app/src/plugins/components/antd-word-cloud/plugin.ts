/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {dataPanel, mappingPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {ShapeAttrs} from '@antv/g-base';
import type {ComponentBaseProps, IThemeItem} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {WritableWordCloudOptions} from '@/shared/components/g2plot/types';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {G2PlotViewHandle} from '@/shared/components/g2plot/createG2PlotView.tsx';
import {g2PlotBehavior, basicG2PlotEvents} from '@/shared/components/g2plot/g2PlotBehavior.ts';
import thumbnail from './word-cloud.webp';

interface AntdWordCloudProps extends ComponentBaseProps {
    style?: WritableWordCloudOptions;
}

function getWordCloudThemePatch(config: Readonly<AntdWordCloudProps>, newTheme: IThemeItem): Partial<AntdWordCloudProps> | undefined {
    if (!newTheme) return;
    const styleConfig = cloneDeep(config.style ?? {});
    const {colors: {main, mainText, supplementSecond, supplementFirst, subText}} = newTheme;
    //图形
    if (styleConfig?.color) {
        styleConfig.color = [main!, mainText!, subText!, supplementFirst!, supplementSecond!];
    }
    //图例
    if ((styleConfig.legend) && (styleConfig.legend.itemName?.style as ShapeAttrs)?.fill)
        (styleConfig!.legend!.itemName!.style as ShapeAttrs).fill = mainText;
    if ((styleConfig?.label) && (styleConfig?.label?.style as ShapeAttrs))
        (styleConfig!.label!.style as ShapeAttrs).fill = mainText;
    return {style: styleConfig};
}

const baseInfo = {
    compName: "Antd词云图",
    compKey: "AntdWordCloud",
    categorize: "chart",
    subCategorize: "wordCloud",
};

const component: DesignerReactComponent<AntdWordCloudProps, G2PlotViewHandle> = {
    ...g2PlotBehavior,
    baseInfo,
    thumbnail,
    events: basicG2PlotEvents,
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./AntdWordCloudConfig.tsx').then(({AntdWordCloudStyle}) => ({default: AntdWordCloudStyle}))),
        dataPanel,
        mappingPanel(() => import('./AntdWordCloudConfig.tsx').then(({AntdWordCloudFieldMapping}) => ({default: AntdWordCloudFieldMapping}))),
    ],
    getThemePatch: getWordCloudThemePatch,

    getAiFeatureInfo() {
        return {
            compKey: "AntdWordCloud",
            compName: "Antd词云图",
            summary: "Antd词云图，用于展示关键词热度和文本频次分布。",
            featureTags: ["Antd词云图", "词云图", "文本热度", "关键词分析", "数据可视化"],
            applicableScenes: ["舆情分析", "关键词统计", "文本热度", "标签聚合"],
            capabilities: ["支持词频权重映射", "支持热点突出", "支持文本热度表达"],
            constraints: ["更适合文本频次数据", "不适合精确数值比较"],
            aliases: ["Word Cloud"],
            categorize: "chart",
            subCategorize: "wordCloud",
        };
    },

    getAiStylePromptTs() {
        return `export interface ComponentStyle {
  /** 数据列表或数据源内容。 */
  data?: Array<{
      /** 值。 */
      value?: number;
      /** 名称。 */
      name?: string;
    }>;
  /** wordField 配置。 */
  wordField?: string;
  /** weightField 配置。 */
  weightField?: string;
  /** colorField 配置。 */
  colorField?: string;
  /** 是否支持 CSS transform。 */
  supportCSSTransform?: boolean;
  /** spiral 配置。 */
  spiral?: string;
  /** 颜色。 */
  color?: string[];
  /** wordStyle 配置。 */
  wordStyle?: {
    /** 字体族。 */
    fontFamily?: string;
    /** 字重。 */
    fontWeight?: number;
    /** 字号。 */
    fontSize?: number[];
    /** rotation 配置。 */
    rotation?: number;
    /** 内边距。 */
    padding?: number;
  };
}`.trim();
    },

    createInitialConfig() {
        const data = [
            {
                value: 9,
                name: "AntV"
            },
            {
                value: 8,
                name: "F2"
            },
            {
                value: 8,
                name: "G2"
            },
            {
                value: 8,
                name: "G6"
            },
            {
                value: 8,
                name: "DataSet"
            },
            {
                value: 8,
                name: "墨者学院"
            },
            {
                value: 6,
                name: "Analysis"
            },
            {
                value: 6,
                name: "Data Mining"
            },
            {
                value: 6,
                name: "Data Vis"
            },
            {
                value: 6,
                name: "Design"
            },
            {
                value: 6,
                name: "Grammar"
            },
            {
                value: 6,
                name: "Graphics"
            },
            {
                value: 6,
                name: "Graph"
            },
            {
                value: 6,
                name: "Hierarchy"
            },
            {
                value: 6,
                name: "Labeling"
            },
            {
                value: 6,
                name: "Layout"
            },
            {
                value: 6,
                name: "Quantitative"
            },
        ];
        return {
            base: {
                id: "",
                name: 'Antd词云图',
                type: 'AntdWordCloud',
            },
            style: {
                data,
                wordField: "name",
                weightField: "value",
                colorField: "name",
                supportCSSTransform: true,
                spiral: "rectangular",
                color: [
                    "#2294ff",
                    "#ff8934",
                    "#f370ff"
                ],
                wordStyle: {
                    fontFamily: "DingTalk JinBuTi",
                    fontWeight: 500,
                    fontSize: [
                        14,
                        37
                    ],
                    rotation: 0,
                    padding: 7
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

export function createAntdWordCloudPlugin(): Plugin {
    return {
        id: 'antd-word-cloud',
        name: baseInfo.compName,
        description: '按权重改变词语大小，用来突出高频或重要词语。',
        logo: {type: 'icon', name: 'IconFontSize'},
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
