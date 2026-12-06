/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {basePanel, filterPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {BaseVideoComponentProps, BaseVideoComponentRef} from './BaseVideoComponent.tsx';
import thumbnail from './baseVideo.webp';



const component: DesignerReactComponent<BaseVideoComponentProps, BaseVideoComponentRef> = {
    baseInfo: {
        compName: "视频",
        compKey: "BaseVideo",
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
                name: '视频',
                type: 'BaseVideo',
            },
            style: {
                src: undefined,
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
    loadView: () => import('./BaseVideoComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./BaseVideoConfig.tsx').then(({ BaseVideoStyleConfig }) => ({default: BaseVideoStyleConfig}))),
        basePanel,
        filterPanel,
    ],
    viewProps: 'config',
    visibility: 'view',
    getAiFeatureInfo() {
        return {
            compKey: "BaseVideo",
            compName: "视频",
            summary: "视频，用于播放视频内容和媒体素材。",
            featureTags: ["视频", "媒体展示", "内容播放", "可视化"],
            applicableScenes: ["视频播放", "素材展示", "监控预览", "媒体看板"],
            capabilities: ["支持视频播放", "支持媒体承载", "支持内容预览"],
            constraints: [],
            aliases: ["Video", "Player"],
            categorize: "media",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    /**
     * 视频资源地址。
     * 通常填写可访问的视频 URL，组件会据此渲染 <video> 标签的 source。
     */
    src?: string;
    /**
     * 是否自动播放。
     * 为 true 时视频在可播放条件满足后自动开始播放。
     */
    autoPlay?: boolean;
    /**
     * 是否显示播放器控制条。
     * 为 true 时展示播放、暂停、进度条、音量等控制能力。
     */
    controls?: boolean;
    /**
     * 是否循环播放。
     * 为 true 时视频播放结束后自动回到开头并再次播放。
     */
    loop?: boolean;
    /**
     * 是否默认静音。
     * 为 true 时播放器以静音状态启动，适合自动播放场景。
     */
    muted?: boolean;
    /**
     * 视频封面图地址。
     * 用于视频未播放前的封面展示，也可在视频加载前提升视觉占位效果。
     */
    poster?: string;
    /**
     * 视频内容填充方式。
     * contain 适合完整展示，cover 适合铺满容器，fill 会强制拉伸，none 保持原尺寸，scale-down 会在原尺寸和 contain 中取较小结果。
     */
    objectFit?: 'contain' | 'cover' | 'fill' | 'none' | 'scale-down';
}`.trim();
    },
};

export function createBaseVideoPlugin(): Plugin {
    return {
        id: 'base-video',
        name: component.baseInfo.compName,
        description: '在画布中播放视频文件。',
        logo: {type: 'icon', name: 'IconPlayCircle'},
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
