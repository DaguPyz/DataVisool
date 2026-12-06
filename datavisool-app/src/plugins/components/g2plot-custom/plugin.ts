/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {Plugin} from '@datavisool/sdk/plugin';
import {IconPalette} from '@datavisool/icons';
import {dataPanel} from '@/shared/designer/componentConfigPanels.ts';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {G2PlotViewHandle} from '@/shared/components/g2plot/createG2PlotView.tsx';
import {g2PlotBehavior, g2PlotEvents} from '@/shared/components/g2plot/g2PlotBehavior.ts';
import type {G2PlotCustomProps} from './View.tsx';
import thumbnail from './g2-plot-custom.webp';

const baseInfo = {
    compName: "G2Plot自定义图表",
    compKey: "G2PlotCustom",
    categorize: "other",
};

const component: DesignerReactComponent<G2PlotCustomProps, G2PlotViewHandle> = {
    ...g2PlotBehavior,
    baseInfo,
    thumbnail,
    events: g2PlotEvents,
    loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        {
            key: 'custom',
            menu: {name: '自定义', icon: IconPalette},
            load: () => import('./G2PlotCustomConfig.tsx'),
        },
        dataPanel,
    ],
    normalizeConfig: undefined,
    changesData({config, view, update}, value) {
        if (config?.data) update({data: {...config.data, value}}, {reRender: false});
        view?.changeData(value);
    },

    getAiFeatureInfo() {
        return {
            compKey: "G2PlotCustom",
            compName: "G2Plot自定义图表",
            summary: "G2Plot自定义图表，用于接入自定义图表渲染逻辑和扩展可视化能力。",
            featureTags: ["G2Plot自定义图表", "自定义图表", "可视化扩展", "图表适配器", "扩展组件"],
            applicableScenes: ["特殊图表需求", "图表扩展", "自定义渲染", "复杂可视化"],
            capabilities: ["支持自定义图表渲染", "支持外部图表配置", "支持复杂可视化扩展"],
            constraints: [],
            aliases: ["Custom Chart", "Chart Adapter"],
            categorize: "other",
        };
    },

    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    customCode: string;
}`.trim();
    },

    createInitialConfig() {

        return {
            base: {
                id: "",
                name: 'G2Plot自定义图表',
                type: 'G2PlotCustom',
            },
            style: {
                customCode: "function renderG2Plot(container, G2Plot, data) {\n" +
                    "    const g2plot = new G2Plot.BidirectionalBar(container, {\n" +
                    "        data: data,\n" +
                    "        layout: 'vertical',\n" +
                    "        xField: 'country',\n" +
                    "        yField: ['2016年耕地总面积', '2016年转基因种植面积'],\n" +
                    "        legend: false,\n" +
                    "        appendPadding: [20, 0],\n" +
                    "        barStyle: {\n" +
                    "            lineWidth: 4\n" +
                    "        },\n" +
                    "        yAxis: {\n" +
                    "            '2016年耕地总面积': {\n" +
                    "                grid: null,\n" +
                    "                label: {\n" +
                    "                    style: {\n" +
                    "                        fill: \"#fff\",\n" +
                    "                        fontSize: 10,\n" +
                    "                    },\n" +
                    "                },\n" +
                    "\n" +
                    "            },\n" +
                    "            '2016年转基因种植面积': {\n" +
                    "                grid: null,\n" +
                    "                label: {\n" +
                    "                    style: {\n" +
                    "                        fill: \"#fff\",\n" +
                    "                        fontSize: 10,\n" +
                    "                    },\n" +
                    "                },\n" +
                    "            },\n" +
                    "        },\n" +
                    "        xAxis: {\n" +
                    "            grid: null,\n" +
                    "            label: {\n" +
                    "                style: {\n" +
                    "                    fill: \"#fff\",\n" +
                    "                    fontSize: 10,\n" +
                    "                },\n" +
                    "            },\n" +
                    "            line: {\n" +
                    "                style: {\n" +
                    "                    stroke: \"#6f6f6f91\",\n" +
                    "                    lineWidth: 1,\n" +
                    "                },\n" +
                    "            },\n" +
                    "            tickLine: null,\n" +
                    "            subTickLine: null,\n" +
                    "            title: null,\n" +
                    "        },\n" +
                    "        label: {\n" +
                    "            position: 'top',\n" +
                    "            style: {\n" +
                    "                fill: '#fff'\n" +
                    "            }\n" +
                    "        },\n" +
                    "    });\n" +
                    "    g2plot.render();\n" +
                    "    return g2plot;\n" +
                    "}",
            },
            data: {
                sourceType: 'static',
                value: [
                    {country: '乌拉圭', '2016年耕地总面积': 13.4, '2016年转基因种植面积': 12.3},
                    {country: '巴拉圭', '2016年耕地总面积': 14.4, '2016年转基因种植面积': 6.3},
                    {country: '南非', '2016年耕地总面积': 18.4, '2016年转基因种植面积': 8.3},
                    {country: '巴基斯坦', '2016年耕地总面积': 34.4, '2016年转基因种植面积': 13.8},
                    {country: '阿根廷', '2016年耕地总面积': 44.4, '2016年转基因种植面积': 19.5},
                    {country: '巴西', '2016年耕地总面积': 24.4, '2016年转基因种植面积': 18.8},
                    {country: '加拿大', '2016年耕地总面积': 54.4, '2016年转基因种植面积': 24.7},
                    {country: '中国', '2016年耕地总面积': 104.4, '2016年转基因种植面积': 5.3},
                    {country: '美国', '2016年耕地总面积': 165.2, '2016年转基因种植面积': 72.9},
                ],
            },
        };
    },
};

export function createG2PlotCustomPlugin(): Plugin {
    return {
        id: 'g2plot-custom',
        name: baseInfo.compName,
        description: '用自定义配置在画布中绘制 G2Plot 图表。',
        logo: {type: 'icon', name: 'IconChartScreen'},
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
