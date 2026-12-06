/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {animationPanel, basePanel, dataPanel, filterPanel, stylePanel, themePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {cloneDeep} from 'lodash';
import type {SwitchComponentProps, SwitchComponentRef} from './BaseSwitchComponent.tsx';
import thumbnail from './base-switch.webp';

const component: DesignerReactComponent<SwitchComponentProps, SwitchComponentRef> = {
    baseInfo: {
        compName: "开关组件",
        compKey: "Switch",
        categorize: "web",
        width: 120,
        height: 32,
    },
    thumbnail,
    events: [
        {
            id: "change",
            name: "状态改变时",
        },
        {
            id: "click",
            name: "点击时",
        },
        {
            id: "on",
            name: "开启时",
        },
        {
            id: "off",
            name: "关闭时",
        },
        {
            id: "toggle",
            name: "切换时",
        },
        {
            id: "valueChange",
            name: "值变化时",
        }
    ],
    createInitialConfig() {
        return {
            base: {
                id: "",
                name: '开关组件',
                type: 'Switch',
            },
            style: {
                token: {
                    colorPrimary: "#4FB8FF",                  // 主高亮色
                    colorPrimaryHover: "#7ACDFF",             // 悬停亮度提升10%（#4FB8FF亮度提升）
                    colorPrimaryBorder: "#4FB8FF",            // 主色边框
                    colorText: "#FFFFFF",                     // 主要文字
                    colorTextLightSolid: "#FFFFFF",           // 主按钮文字
                    fontSize: 14,                             // 字体大小 14px
                },
                components: {
                    handleSize: 20,                           // 开关把手大小
                    trackHeight: 24,                          // 开关轨道高度
                    trackMinWidth: 44,                        // 轨道最小宽度
                    trackPadding: 2,                          // 轨道内边距
                    handleBg: "#FFFFFF",                      // 把手背景色
                    colorBgContainer: "#2C2C3E",              // 容器背景色
                },
                props: {
                    checkedChildren: "开",
                    unCheckedChildren: "关",
                    loading: false,                               // 非加载状态
                    disabled: false,                              // 非禁用状态
                    size: 'default',                        // 默认尺寸
                },
                label: {
                    content: "",
                    position: 'left',
                    color: '#FFFFFF',
                    fontSize: 14,
                    fontWeight: 400,
                    fontFamily: "",
                },
            },
            data: {
                sourceType: 'static',
                value: false
            },
            filter: {
                enable: false,
                blur: 0,
                brightness: 1,
                contrast: 1,
                opacity: 1,
                saturate: 1,
                hueRotate: 0
            }
        };
    },
    loadView: () => import('./BaseSwitchComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
    configPanels: [
        stylePanel(() => import('./BaseSwitchStyleConfig.tsx').then(({ SwitchStyleConfig }) => ({default: SwitchStyleConfig}))),
        dataPanel,
        basePanel,
        animationPanel,
        themePanel,
        filterPanel,
    ],
    viewProps: ({config, changeData}) => ({...config, controller: {changeData}}),
    visibility: 'view',
    updateView(view, config, _patch, {changeData}) {
        view.updateConfig({...config, controller: {changeData}});
    },
    eventPayloads: {
        change: value => value,
        click: value => value,
        toggle: value => value,
        valueChange: value => value,
    },
    changesData({config, view}, data, emitValueChange = true) {
        if (config?.data) config.data.value = data;
        if (emitValueChange && typeof data === 'boolean') view?.setValue(data);
    },
    getThemePatch(config, newTheme) {
        // 1. 基础校验
        if (!newTheme?.colors || !config?.style) return;

        const styleConfig = cloneDeep(config.style);
        const {main, mainText, background, supplementFirst} = newTheme.colors;

        // 2. 更新 token 层级 (基础变量)
        if (styleConfig.token) {
            const token = styleConfig.token;
            // 主色映射
            if (main) {
                token.colorPrimary = main;
                token.colorPrimaryBorder = main;
                // 这里的 Hover 暂时设为 main，如果需要亮度变化可在此处理
                token.colorPrimaryHover = main;
            }
            // 文字颜色映射
            if (mainText) {
                token.colorText = mainText;
                token.colorTextLightSolid = mainText;
            }
        }

        // 3. 更新 components 层级 (组件局部变量)
        if (styleConfig.components) {
            const comp = styleConfig.components;
            // 容器背景通常对应 supplementFirst 或 background
            if (supplementFirst || background) {
                comp.colorBgContainer = supplementFirst ?? background;
            }
            // 把手背景可根据主题色微调，默认白色，也可映射为 mainText 的反色
            comp.handleBg = "#FFFFFF";
        }

        // 4. 更新 label 层级 (标签样式)
        if (styleConfig.label) {
            const label = styleConfig.label;
            if (mainText) label.color = mainText;
            // 如果存在 subText，可以考虑将其应用到 label 的 content 或次级说明上
        }

        // 5. 提交更新并重绘
        return {style: styleConfig};
    },
    getAiFeatureInfo() {
        return {
            compKey: "Switch",
            compName: "开关组件",
            summary: "开关组件，用于切换布尔状态和启用关闭行为。",
            featureTags: ["开关组件", "开关", "状态切换", "布尔控制", "页面控件"],
            applicableScenes: ["功能启停", "状态切换", "权限配置", "布尔表单"],
            capabilities: ["支持开关切换", "支持状态绑定", "支持布尔表达"],
            constraints: [],
            aliases: ["Switch", "Toggle"],
            categorize: "web",
        };
    },
    getAiStylePromptTs() {
        return `export interface ComponentStyle {
    token?: {
        colorPrimary?: string;
        colorPrimaryHover?: string;
        colorPrimaryBorder?: string;
        colorText?: string;
        colorTextLightSolid?: string;
        fontSize?: number;
    },
    components?: {
        handleSize?: number;
        trackHeight?: number;
        trackMinWidth?: number;
        trackPadding?: number;
        handleBg?: string;
        colorBgContainer?: string;
    },
    props: {
        size?: 'default' | 'small';
        loading?: boolean;
        disabled?: boolean;
        checkedChildren?: string;
        unCheckedChildren?: string;
    },
    label?: {
        // 标签样式
        content?: string;
        position?: 'left' | 'right';
        color?: string;
        fontSize?: number;
        fontWeight?: number;
        fontFamily?: string;
    }
}`.trim();
    },
};

export function createBaseSwitchPlugin(): Plugin {
    return {
        id: 'base-switch',
        name: component.baseInfo.compName,
        description: '在画布中提供开关，并把开关状态交给交互逻辑。',
        logo: {type: 'icon', name: 'IconToggle'},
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
