/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {animationPanel, basePanel, dataPanel, filterPanel, stylePanel, themePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {TabComponentProps, TabComponentRef} from './BaseTabComponent.tsx';
import thumbnail from './tab.webp';

const component: DesignerReactComponent<TabComponentProps, TabComponentRef> = {
    baseInfo: {
        compName: "按钮选项卡",
        compKey: "BaseTab",
        categorize: "web",
        width: 300,
        height: 48,
    },
    thumbnail,
    events: [
        {
            id: "change",
            name: "选中改变时",
        },
        {
            id: "valueChange",
            name: "值变化时",
        },
        {
            id: "click",
            name: "点击选项时",
        }
    ],
    createInitialConfig() {
        return {
            base: {
                id: "",
                name: '按钮选项卡',
                type: 'BaseTab',
            },
            style: {
                fontFamily: '',

                // 容器默认
                containerBgColor: 'transparent',
                containerRadius: 8,
                containerBorderWidth: 0,
                containerBorderColor: 'transparent',
                containerPadding: 4,
                itemGap: 8,
                layout: 'horizontal',
                justifyContent: 'flex-start',
                flexWrap: false,

                // 模式与数据
                mode: 'single',

                // 默认项
                itemBgColor: '#2C2C3E',
                itemColor: '#A0A0B2',
                itemRadius: 4,
                itemBorderWidth: 1,
                itemBorderColor: '#3A3A4E', // 微弱边框
                itemFontSize: 14,
                itemFontWeight: 400,
                itemHeight: 32,
                itemMinWidth: 80,
                itemPadding: '4px 12px',

                // 选中项
                activeBgColor: '#4FB8FF',
                activeColor: '#FFFFFF',
                activeBorderColor: 'transparent',
                activeFontWeight: 600,
                activeShadow: '0 2px 8px rgba(79, 184, 255, 0.3)',

                // 悬停
                itemHoverBgColor: '#343447',
                itemHoverColor: '#FFFFFF',
                itemHoverBorderColor: '#4FB8FF',
            },
            data: {
                sourceType: 'static',
                value: [
                    {label: '选项一', value: '1'},
                    {label: '选项二', value: '2'},
                    {label: '选项三', value: '3'}
                ]
            }
        };
    },
    loadView: () => import('./BaseTabComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./BaseTabStyleConfig.tsx').then(({ BaseTabStyleConfig }) => ({default: BaseTabStyleConfig}))),
        dataPanel,
        basePanel,
        animationPanel,
        themePanel,
        filterPanel,
    ],
    viewProps: 'config',
    visibility: 'view',
    eventPayloads: {change: value => value, valueChange: value => value, click: (option, value) => ({option, value})},
    changesData({config, view}, data) {
        if (config?.data) config.data.value = data;
        view?.setOptions(data);
    },
    getThemePatch(config, newTheme) {
        if (!newTheme || !config?.style) return;
        const styleConfig = cloneDeep(config.style);
        const {
            colors: {
                main,             // 主高亮色 #4FB8FF
                mainText,         // 主要文字 #FFFFFF
                subText,          // 次级文字 #A0A0B2
                background,       // 整体背景 #1E1E2F
                supplementFirst,  // 容器背景 #2C2C3E
            }
        } = newTheme;

        // 1. 容器整体样式赋值
        if (supplementFirst || background) {
            styleConfig.containerBgColor = supplementFirst ?? background;
        }
        styleConfig.containerBorderColor = "#3A3A4E"; // 遵循输入框/容器边框规范

        // 2. 未选中项样式 (默认态)
        styleConfig.itemBgColor = "transparent";      // 默认项背景通常透明或与容器一致
        styleConfig.itemColor = subText ?? "#A0A0B2"; // 默认使用次级文字颜色
        styleConfig.itemBorderColor = "transparent";

        // 3. 选中项样式 (激活态)
        if (main) {
            styleConfig.activeBgColor = main;           // 主高亮背景
            styleConfig.activeBorderColor = main;
        }
        styleConfig.activeColor = "#FFFFFF";          // 激活态文字固定为白色以保证对比度

        // 4. 悬停样式 (Hover 态)
        // 根据要求：悬停背景高亮 10% 亮度提升，通常表现为微亮处理
        styleConfig.itemHoverBgColor = "rgba(255, 255, 255, 0.08)";
        styleConfig.itemHoverColor = mainText ?? "#FFFFFF";
        styleConfig.itemHoverBorderColor = main;

        // 重新渲染
        return {style: styleConfig};
    },
    getAiFeatureInfo() {
        return {
            compKey: "BaseTab",
            compName: "按钮选项卡",
            summary: "按钮选项卡，用于切换内容分区和组织多个展示区域。",
            featureTags: ["按钮选项卡", "选项卡", "内容切换", "分区展示", "页面控件"],
            applicableScenes: ["内容分区", "模块切换", "页面导航", "多区域展示"],
            capabilities: ["支持分区切换", "支持状态切换", "支持内容编排"],
            constraints: [],
            aliases: ["Tabs", "Tab"],
            categorize: "web",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    // 基础字体
    fontFamily?: string;

    // 容器样式
    containerBgColor?: string;
    containerRadius?: number;
    containerBorderWidth?: number;
    containerBorderColor?: string;
    containerPadding?: number; // 内边距
    itemGap?: number; // 间距
    containerShadow?: string;

    // 布局配置
    layout?: 'horizontal' | 'vertical';
    justifyContent?: 'flex-start' | 'center' | 'flex-end' | 'space-between';
    flexWrap?: boolean;

    // 选项配置
    mode?: 'single' | 'multiple'; // 单选或多选

    // 未选中项样式 (默认)
    itemBgColor?: string;
    itemColor?: string;
    itemRadius?: number;
    itemBorderWidth?: number;
    itemBorderColor?: string;
    itemFontSize?: number;
    itemFontWeight?: number;
    itemHeight?: number;
    itemMinWidth?: number;
    itemPadding?: string; // e.g. "4px 12px"
    itemShadow?: string;

    // 选中项样式
    activeBgColor?: string;
    activeColor?: string;
    activeBorderColor?: string;
    activeFontWeight?: number;
    activeShadow?: string;

    // 悬停样式
    itemHoverBgColor?: string;
    itemHoverColor?: string;
    itemHoverBorderColor?: string;
}`.trim();
    },
};

export function createBaseTabPlugin(): Plugin {
    return {
        id: 'base-tab',
        name: component.baseInfo.compName,
        description: '在画布中提供标签页切换，并输出选中的项。',
        logo: {type: 'icon', name: 'IconTabs'},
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
