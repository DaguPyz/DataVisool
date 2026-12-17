/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerReactViewBehavior} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ComponentBaseProps, EventInfo} from '@datavisool/sdk/types';
import type {G2PlotViewHandle} from './createG2PlotView.tsx';

export const basicG2PlotEvents: readonly EventInfo[] = [
    {id: 'dataChange', name: '数据变更时'},
    {id: 'globalClick', name: '点击整个组件时'},
    {id: 'elementClick', name: '点击图形数据元素时'},
];

export const g2PlotEvents: readonly EventInfo[] = [
    ...basicG2PlotEvents,
    {id: 'legendClick', name: '点击图例时'},
    {id: 'elementNameClick', name: '点击图例名称时'},
    {id: 'axisLabelClick', name: '点击坐标文字时'},
];

type G2PlotBehavior = DesignerReactViewBehavior<ComponentBaseProps, G2PlotViewHandle>;

export const g2PlotBehavior = {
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
} satisfies G2PlotBehavior;

export const g2PlotPercentBehavior = {
    ...g2PlotBehavior,
    normalizeConfig(config) {
        const value = config.data?.value;
        if (typeof value !== 'number' || !Number.isFinite(value) || config.style?.percent === value) return config;
        return {...config, style: {...config.style, percent: value}};
    },
    changesData({config, view, update}, value) {
        update({
            ...(config?.data && {data: {...config.data, value}}),
            style: {percent: value},
        }, {reRender: false});
        view?.changeData(value);
    },
} satisfies G2PlotBehavior;
