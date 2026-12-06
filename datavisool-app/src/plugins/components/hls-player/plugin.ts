/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {animationPanel, basePanel, filterPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {HlsPlayerComponentProps, HlsPlayerComponentRef} from './HlsPlayerComponent.tsx';
import thumbnail from './hls-player.webp';

const component: DesignerReactComponent<HlsPlayerComponentProps, HlsPlayerComponentRef> = {
    baseInfo: {
        compName: "HLS视频流",
        compKey: "HlsPlayer",
        categorize: "media",
    },
    thumbnail,
    events: [
        {
            id: "click",
            name: "点击时",
        }
    ],
    createInitialConfig() {
        return {
            base: {
                id: "",
                name: 'HLS视频流',
                type: 'HlsPlayer',
            },
            style: {
                url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'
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
    loadView: () => import('./HlsPlayerComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./HlsPlayerConfig.tsx').then(({ HlsPlayerConfig }) => ({default: HlsPlayerConfig}))),
        basePanel,
        animationPanel,
        filterPanel,
    ],
    viewProps: 'config',
    getAiFeatureInfo() {
        return {
            compKey: "HlsPlayer",
            compName: "HLS视频流",
            summary: "HLS视频流，用于播放 HLS 协议的视频流内容。",
            featureTags: ["HLS视频流", "流媒体", "视频播放", "媒体内容"],
            applicableScenes: ["直播播放", "监控预览", "流媒体展示", "视频看板"],
            capabilities: ["支持 HLS 流播放", "支持视频控制", "支持流媒体承载"],
            constraints: [],
            aliases: ["HLS Player"],
            categorize: "media",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    url?: string;
}`.trim();
    },
};

export function createHlsPlayerPlugin(): Plugin {
    return {
        id: 'hls-player',
        name: component.baseInfo.compName,
        description: '在画布中播放 HLS 视频流。',
        logo: {type: 'icon', name: 'IconVideoCamera'},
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
