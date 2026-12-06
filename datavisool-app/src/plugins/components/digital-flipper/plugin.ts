/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {dataPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {DigitalFlipperComponentProps, DigitalFlipperComponentRef} from './DigitalFlipperComponent.tsx';
import thumbnail from './digital-flipper.webp';

const component: DesignerReactComponent<DigitalFlipperComponentProps, DigitalFlipperComponentRef> = {
    baseInfo: {
        compName: "数字翻牌器",
        compKey: "DigitalFlipper",
        categorize: "info",
        width: 200,
        height: 50,
    },
    thumbnail,
    events: [
        {
            id: "click",
            name: "点击时",
        },
        {
            id: "dataChange",
            name: "数据变化时"
        }
    ],
    createInitialConfig() {
        return {
            base: {
                id: "",
                name: '数字翻牌器',
                type: 'DigitalFlipper',
            },
            style: {
                fontSize: 20,
                fontWeight: 500,
                fontFamily: 'Microsoft YaHei',
                color: '#ffffff',
                type: 'caper',
                justifyContent: 'center',
                alignItems: 'center',
                prefix: '',
                suffix: '',
                decimalPlaces: 0,
                separator: ',',
                duration: 1,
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
                value: 123456789
            }
        };
    },
    loadView: () => import('./DigitalFlipperComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./DigitalFlipperConfig.tsx').then(({ DigitalFlipperConfig }) => ({default: DigitalFlipperConfig}))),
        dataPanel,
    ],
    viewProps: 'config',
    visibility: 'view',
    viewEvents: ['click'],
    updateView(view, config, patch) {
        view.updateConfig(config, ['prefix', 'suffix', 'decimalPlaces', 'separator', 'duration', 'type']
            .some(key => patch.style && key in patch.style));
    },
    changesData({config, view}, data) {
        if (config?.data) config.data.value = data;
        view?.changeData(data);
    },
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
            compKey: "DigitalFlipper",
            compName: "数字翻牌器",
            summary: "数字翻牌器，用于展示实时数值增长、KPI 和动态统计。",
            featureTags: ["数字翻牌器", "数值展示", "实时统计", "信息组件"],
            applicableScenes: ["KPI看板", "实时数据", "指标展示", "大屏统计"],
            capabilities: ["支持数字翻牌动画", "支持动态数值刷新", "支持KPI展示"],
            constraints: [],
            aliases: ["Flipper", "Counter"],
            categorize: "info",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    fontSize?: number;
    fontWeight?: number;
    fontFamily?: string;
    color?: string;
    type?: 'slide' | 'caper';
    alignItems?: string;
    justifyContent?: string;
    prefix?: string;
    suffix?: string;
    decimalPlaces?: number;
    separator?: string;
    duration?: number;
    backgroundImage?: string;
    backgroundClip?: string;
    WebkitBackgroundClip?: string;
    WebkitTextFillColor?: string;
}`.trim();
    },
};

export function createDigitalFlipperPlugin(): Plugin {
    return {
        id: 'digital-flipper',
        name: component.baseInfo.compName,
        description: '用翻牌动画显示数字变化。',
        logo: {type: 'icon', name: 'IconRotate'},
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
