/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {animationPanel, basePanel, filterPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {FlvPlayerComponentProps, FlvPlayerComponentRef} from './FlvPlayerComponent.tsx';
import thumbnail from './flv-player.webp';

const component: DesignerReactComponent<FlvPlayerComponentProps, FlvPlayerComponentRef> = {
    baseInfo: {
        compName: "FLV视频流",
        compKey: "FlvPlayer",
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
                name: 'FLV视频流',
                type: 'FlvPlayer',
            },
            style: {
                url: ''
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
    loadView: () => import('./FlvPlayerComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./FlvPlayerConfig.tsx').then(({ FlvPlayerConfig }) => ({default: FlvPlayerConfig}))),
        basePanel,
        animationPanel,
        filterPanel,
    ],
    viewProps: 'config',
    visibility: 'view',
    getAiFeatureInfo() {
        return {
            compKey: "FlvPlayer",
            compName: "FLV视频流",
            summary: "FLV视频流，用于播放 FLV 协议的视频流内容。",
            featureTags: ["FLV视频流", "流媒体", "视频播放", "媒体内容"],
            applicableScenes: ["直播播放", "监控预览", "流媒体展示", "视频看板"],
            capabilities: ["支持 FLV 流播放", "支持视频控制", "支持流媒体承载"],
            constraints: [],
            aliases: ["FLV Player"],
            categorize: "media",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    url?: string;
}`.trim();
    },
};

export function createFlvPlayerPlugin(): Plugin {
    return {
        id: 'flv-player',
        name: component.baseInfo.compName,
        description: '在画布中播放 FLV 视频流。',
        logo: {type: 'icon', name: 'IconFilm'},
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
