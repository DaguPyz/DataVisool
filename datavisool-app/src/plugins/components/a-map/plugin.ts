/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {IconPalette} from '@datavisool/icons';
import {AnimationConfig, BaseInfo, FilterConfig, ThemeConfig} from '@datavisool/sdk/host';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {globalMessageKey, type GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {AMapComponentProps, AMapComponentRef} from './AMapComponent.tsx';
import thumbnail from './a-map.webp';

const deprecationNotice = '该组件已过时，不再维护，将在未来版本中移除。';

function createComponent(globalMessage: GlobalMessageService): DesignerReactComponent<AMapComponentProps, AMapComponentRef> {
    return {
        baseInfo: {compName: '自定义高德地图', compKey: 'AMap', categorize: 'map', deprecated: deprecationNotice},
        thumbnail,
        events: [{id: 'click', name: '点击时'}],
        loadView: () => import('./AMapComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
        configPanels: [
            {key: 'style', menu: {name: '样式', icon: IconPalette}, load: () => import('./AMapConfig.tsx')},
            {key: 'base', View: BaseInfo},
            {key: 'animation', View: AnimationConfig},
            {key: 'theme', View: ThemeConfig},
            {key: 'filter', View: FilterConfig},
        ],
        viewProps: ({config}) => ({...config, globalMessage}),
        viewEvents: ['click'],
        createEffects({config}) {
            return {
                mounted() {
                    if (!config?.style || !window.AMap) return;
                    if (window.AMap_Key) config.style.key = window.AMap_Key;
                    if (window.AMap_securityJsCode) config.style.securityJsCode = window.AMap_securityJsCode;
                },
            };
        },
        getAiFeatureInfo() {
            return {
                compKey: "AMap",
                compName: "自定义高德地图",
                summary: "自定义高德地图，用于地图定位、地理分布和空间数据展示。",
                featureTags: ["自定义高德地图", "地图", "地理信息", "空间可视化", "地图组件"],
                applicableScenes: ["地理位置展示", "区域分布分析", "轨迹/点位展示", "地图看板"],
                capabilities: ["支持地图底图", "支持坐标点位", "支持空间数据展示"],
                constraints: [deprecationNotice],
                aliases: ["AMap", "Map"],
                categorize: "map",
            };
        },
        getAiStylePromptTs() {
            return `export interface ComponentStyle {
    key?: string;
    securityJsCode?: string;
    customCode?: string;
}`.trim();
        },
        createInitialConfig() {
            return {
                base: {
                    id: "",
                    name: '自定义高德地图',
                    type: 'AMap',
                },
                style: {
                    key: "",
                    securityJsCode: "",
                    customCode: "function(container, AMap, bpTriggers) {\n" +
                        "    let map = new AMap.Map(container, {\n" +
                        "        zoom: 11.43,\n" +
                        "        center: [120.2446746826172, 30.199146446037616],\n" +
                        "        pitch: 55,\n" +
                        "        rotation: 20,\n" +
                        "        showLabel: true,\n" +
                        "        viewMode: '3D',\n" +
                        "        mapStyle: 'amap://styles/dark',\n" +
                        "    });\n" +
                        "    return map;\n" +
                        "}"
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
            };
        },
    };
}

export function createAMapPlugin(): Plugin {
    return {
        id: 'a-map',
        name: '自定义高德地图',
        description: '在画布中显示可配置的高德地图。',
        logo: {type: 'icon', name: 'IconMap'},
        category: 'component',
        version: '0.1.0',
        requires: [designerLayerRenderersKey, globalMessageKey],
        provides: [],
        activate(context) {
            const withdraw = context.get(designerLayerRenderersKey).registerReactComponent(createComponent(context.get(globalMessageKey)));
            context.onStop({
                withdraw(scope) {
                    if (scope === 'plugin') return withdraw();
                },
            });
            context.onDispose(withdraw);
        },
    };
}
