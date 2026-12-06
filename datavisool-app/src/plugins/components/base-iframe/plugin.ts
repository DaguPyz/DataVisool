/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {basePanel, filterPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {BaseIframeComponentProps, default as IframeView} from './BaseIframeComponent.tsx';
import thumbnail from './base-iframe.webp';

const component: DesignerReactComponent<BaseIframeComponentProps, IframeView> = {
    baseInfo: {
        compName: "基础iframe",
        compKey: "BaseIframe",
        categorize: "web",
    },
    thumbnail,
    events: [
        {
            id: "load",
            name: "iframe加载完成时",
        }
    ],
    createInitialConfig() {
        return {
            base: {
                id: "",
                name: '基础iframe',
                type: 'BaseIframe',
            },
            style: {
                src: '',
            },
        };
    },
    loadView: () => import('./BaseIframeComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./BaseIframeConfig.tsx').then(({ BaseIframeStyleConfig }) => ({default: BaseIframeStyleConfig}))),
        basePanel,
        filterPanel,
    ],
    viewProps: 'config',
    visibility: 'view',
    updateView(view, config) { view.setState(config); },
    bindViewEvents(view, handlers) { view.eventHandlerMap = handlers; },
    getAiFeatureInfo() {
        return {
            compKey: "BaseIframe",
            compName: "基础iframe",
            summary: "基础iframe，用于嵌入外部页面或独立内容容器。",
            featureTags: ["基础iframe", "iframe", "页面嵌入", "内容承载", "页面控件"],
            applicableScenes: ["外部页面嵌入", "文档预览", "网页承载", "内容聚合"],
            capabilities: ["支持外部页面嵌入", "支持链接承载", "支持独立内容展示"],
            constraints: [],
            aliases: ["Iframe", "Embed"],
            categorize: "web",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    src?: string;
}`.trim();
    },
};

export function createBaseIframePlugin(): Plugin {
    return {
        id: 'base-iframe',
        name: component.baseInfo.compName,
        description: '把指定 URL 的网页嵌入画布。',
        logo: {type: 'icon', name: 'IconBrowser'},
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
