/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {dataPanel, stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {CarouselComponentProps, CarouselComponentRef} from './CarouselComponent.tsx';
import thumbnail from './carousel.webp';

const component: DesignerReactComponent<CarouselComponentProps, CarouselComponentRef> = {
    baseInfo: {
        compName: "轮播图",
        compKey: "carousel",
        categorize: "web",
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
                name: '轮播图',
                type: 'carousel',
            },
            style: {
                autoplay: true,
                autoplaySpeed: 3000,
                dots: true,
                fade: false,
                speed: 500,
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
                value: [thumbnail, thumbnail]
            }
        };
    },
    loadView: () => import('./CarouselComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./CarouselConfig.tsx').then(({ CarouselConfig }) => ({default: CarouselConfig}))),
        dataPanel,
    ],
    viewProps: 'config',
    visibility: 'view',
    changesData: true,
    getAiFeatureInfo() {
        return {
            compKey: "carousel",
            compName: "轮播图",
            summary: "轮播图，用于轮播展示图文内容或多页展示素材。",
            featureTags: ["轮播图", "内容轮播", "图文展示", "页面控件"],
            applicableScenes: ["首页 Banner", "内容展示", "活动展示", "素材轮播"],
            capabilities: ["支持轮播切换", "支持自动播放", "支持内容分页"],
            constraints: [],
            aliases: ["Carousel", "Slider"],
            categorize: "web",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    //自动播放
    autoplay?: boolean;
    //自动播放速度
    autoplaySpeed?: number;
    //显示按钮
    dots?: boolean;
    //渐变切换
    fade?: boolean;
    //切换动效时间
    speed?: number;
}`.trim();
    },
};

export function createCarouselPlugin(): Plugin {
    return {
        id: 'carousel',
        name: component.baseInfo.compName,
        description: '在画布中轮播多张图片。',
        logo: {type: 'icon', name: 'IconCards'},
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
