/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {IconGrid, IconBrowser, IconCube, IconMap, IconMonitor, IconShapes, IconPieChart, IconPalette, IconText} from "@datavisool/icons";
import type {DesignerCatalogCategory, DesignerCatalogCategories} from '@datavisool/sdk/plugin/contracts/designerCatalog';

const baseComponentCategorize: readonly DesignerCatalogCategory[] = [
    {
        key: "all",
        name: "所有",
        icon: IconGrid,
    },
    {
        key: "chart",
        name: "图表",
        icon: IconPieChart,
    },
    {
        key: "info",
        name: "信息",
        icon: IconText,
    },
    {
        key: "map",
        name: "地图",
        icon: IconMap,
    },
    {
        key: "ornament",
        name: "装饰",
        icon: IconPalette,
    },
    {
        key: "model",
        name: "模型",
        icon: IconCube,
    },
    {
        key: "media",
        name: "媒体",
        icon: IconMonitor,
    },
    {
        key: "web",
        name: "web元素",
        icon: IconBrowser,
    },
    {
        key: "other",
        name: "其他",
        icon: IconShapes
    }
];

const baseComponentSubCategorize: readonly DesignerCatalogCategory[] = [
    {
        key: "all",
        name: "所有",
    },
    {
        key: "bar",
        name: "条形图",
        parentKey: "chart"
    },
    {
        key: "column",
        name: "柱状图",
        parentKey: "chart"
    },
    {
        key: "line",
        name: "折线图",
        parentKey: "chart"
    },
    {
        key: "pie",
        name: "饼图",
        parentKey: "chart"
    },
    {
        key: "scatter",
        name: "散点图",
        parentKey: "chart"
    },
    {
        key: "wordCloud",
        name: "词云图",
        parentKey: "chart"
    },
    {
        key: "area",
        name: "面积图",
        parentKey: "chart"
    },
    {
        key: "radar",
        name: "雷达图",
        parentKey: "chart"
    },
    {
        key: "funnel",
        name: "漏斗图",
        parentKey: "chart"
    },
    {
        key: "progress",
        name: "进度图",
        parentKey: "chart"
    },
    {
        key: "rose",
        name: "玫瑰图",
        parentKey: "chart"
    },
    {
        key: "radial",
        name: "玉珏图",
        parentKey: "chart"
    },
];

function mergeCategories(
    defaults: readonly DesignerCatalogCategory[],
    custom: readonly DesignerCatalogCategory[],
    keyOf: (category: DesignerCatalogCategory) => string,
): readonly DesignerCatalogCategory[] {
    const categories = new Map(defaults.map(category => [keyOf(category), category]));
    for (const category of custom) {
        const key = keyOf(category);
        if (!categories.has(key)) categories.set(key, category);
    }
    return [...categories.values()];
}

export function createComponentCategories(custom: DesignerCatalogCategories): DesignerCatalogCategories {
    return {
        categories: mergeCategories(baseComponentCategorize, custom.categories, category => category.key),
        subCategories: mergeCategories(baseComponentSubCategorize, custom.subCategories,
            category => JSON.stringify([category.parentKey, category.key])),
    };
}
