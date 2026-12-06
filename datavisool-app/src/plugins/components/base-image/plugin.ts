/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {basePanel, dataPanel, filterPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {createElement} from 'react';
import type {BaseImageComponentProps, default as ImageView} from './BaseImageComponent.tsx';
import thumbnail from './baseImage.webp';

function createComponent(request: Pick<BackendRequestService, 'upload'>): DesignerReactComponent<BaseImageComponentProps, ImageView> {
    return {
        baseInfo: {
            compName: "基础图片",
            compKey: "BaseImage",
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
                    name: '基础图片',
                    type: 'BaseImage',
                },
                style: {
                    type: 'online',
                    localUrl: '',
                    onLineUrl: '',
                    opacity: 1,
                },
                data: {
                    sourceType: 'static',
                    value: ''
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
        loadView: () => import('./BaseImageComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
        configPanels: [
            stylePanel(async () => {
                const {BaseImageStyleConfig: Panel} = await import('./BaseImageConfig.tsx');
                return {default: ({controller}) => createElement(Panel, {controller, request})};
            }),
            dataPanel,
            basePanel,
            filterPanel,
        ],
        viewProps: 'config',
        visibility: 'view',
        updateView(view, config) { view.setState(config); },
        bindViewEvents(view, handlers) { view.eventHandlerMap = handlers; },
        changesData({config, update}, data) {
            update({data: {...(config?.data ?? {sourceType: 'static'}), value: data}});
        },
        getAiFeatureInfo() {
            return {
                compKey: "BaseImage",
                compName: "基础图片",
                summary: "基础图片，用于展示图片素材、静态视觉内容和数据源驱动的图片。",
                featureTags: ["基础图片", "图片", "媒体展示", "视觉素材", "可视化"],
                applicableScenes: ["素材展示", "图文看板", "图片预览", "内容展示"],
                capabilities: ["支持图片展示", "支持预览与缩放", "支持静态素材承载", "支持数据源驱动"],
                constraints: [],
                aliases: ["Image"],
                categorize: "media",
            };
        },
        getAiStylePromptTs() {
            return `export interface ComponentStyle {
    /**
     * 图片来源模式。
     * online 表示使用在线链接，local 表示使用本地上传资源。
     * 这个字段会决定 onLineUrl 和 localUrl 中哪一个作为当前图片地址来源。
     */
    type?: 'online' | 'local';
    /**
     * 在线图片地址。
     * 仅在 type = 'online' 时生效，通常填写可直接访问的图片 URL。
     */
    onLineUrl?: string;
    /**
     * 本地图片地址。
     * 仅在 type = 'local' 时生效，通常由上传组件或本地资源转换流程写入。
     */
    localUrl?: string;
    /**
     * 图片内容 hash。
     * 用于资源去重、重复图片识别和本地资源复用。
     */
    hash?: string;
    /**
     * 图片透明度。
     * 取值通常在 0 到 1 之间，数值越小图片越透明。
     */
    opacity?: number;
}`.trim();
        },
    };
}

export function createBaseImagePlugin(): Plugin {
    return {
        id: 'base-image',
        name: '基础图片',
        description: '在画布中展示图片并控制其显示样式。',
        logo: {type: 'icon', name: 'IconImage'},
        category: 'component',
        version: '0.1.0',
        requires: [designerLayerRenderersKey, backendRequestKey],
        provides: [],
        activate(context) {
            const withdraw = context.get(designerLayerRenderersKey).registerReactComponent(createComponent(context.get(backendRequestKey)));
            context.onStop({
                withdraw(scope) {
                    if (scope === 'plugin') return withdraw();
                },
            });
            context.onDispose(withdraw);
        },
    };
}
