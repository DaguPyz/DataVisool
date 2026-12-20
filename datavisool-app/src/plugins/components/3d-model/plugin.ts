/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {stylePanel} from '@/shared/designer/componentConfigPanels.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {createElement} from 'react';
import type {ThreeModelComponentProps, ThreeModelComponentRef} from './ThreeModelComponent.tsx';
import thumbnail from './three-model.webp';

function createComponent(request: Pick<BackendRequestService, 'post'>): DesignerReactComponent<ThreeModelComponentProps, ThreeModelComponentRef> {
    return {
        baseInfo: {
            compName: "3D 模型查看器",
            compKey: "ThreeModel",
            categorize: "model",
            subCategorize: "3d",
            width: 400,
            height: 300,
        },
        thumbnail,
        events: [],
        createInitialConfig() {
            return {
                base: {
                    id: "",
                    name: "3D 模型查看器",
                    type: "ThreeModel",
                },
                style: {
                    source: {
                        type: "online",
                        url: "https://threejs.org/examples/models/gltf/Parrot.glb",
                        format: "glb"
                    },
                    scene: {
                        background: {
                            type: "transparent",
                            value: "#f0f0f0"
                        },
                        environment: {
                            preset: "city",
                            intensity: 1,
                            blur: 0
                        }
                    },
                    camera: {
                        fov: 37,
                        position: [
                            0,
                            0,
                            120
                        ],
                        controls: {
                            enable: true,
                            interactive: false,
                            autoRotate: true,
                            autoRotateSpeed: 1,
                            enableDamping: true
                        }
                    },
                    lights: {
                        ambient: {
                            intensity: 0.5,
                            color: "#ffffff"
                        },
                        directional: {
                            intensity: 1,
                            color: "#ffffff",
                            position: [
                                5,
                                5,
                                5
                            ]
                        }
                    },
                    display: {
                        mode: "standard",
                        scale: 1,
                        autoCenter: false
                    }
                },
            };
        },
        loadView: () => import('./ThreeModelComponent.tsx').then(({CanvasView}) => ({default: CanvasView})),
        configPanels: [
            stylePanel(async () => {
                const {default: Panel} = await import('./ThreeModelStyleConfig.tsx');
                return {default: ({controller}) => createElement(Panel, {controller, request})};
            }),
        ],
        viewProps: 'config',
        visibility: 'view',
        viewEvents: ['click'],
        getAiFeatureInfo() {
            return {
                compKey: "ThreeModel",
                compName: "3D 模型查看器",
                summary: "加载并展示三维模型，支持调整视角和播放模型动画。",
                featureTags: ["3D模型", "三维展示", "媒体内容", "可视化"],
                applicableScenes: ["三维模型预览", "空间展示", "工业看板", "数字孪生"],
                capabilities: ["支持三维模型加载", "支持旋转缩放", "支持空间内容展示"],
                constraints: ["仅调整展示效果，不编辑模型结构或源文件。"],
                aliases: ["3D模型", "3D 模型", "3D Model Viewer", "3D Model", "Three Model"],
                categorize: "model",
                subCategorize: "3d",
            };
        },
        getAiStylePromptTs() {
            return `export interface ComponentStyle {
  /** 来源。 */
  source?: {
    /** 地址。 */
    url?: string;
    format?: 'glb' | 'gltf' | 'fbx' | 'obj';
  };
  /** scene 配置。 */
  scene?: {
    /** 背景配置/背景颜色。 */
    background?: {
      type?: 'transparent' | 'color' | 'sky' | 'environment';
      /** 值。 */
      value?: string;
    };
    /** environment 配置。 */
    environment?: {
      preset?: 'city' | 'park' | 'lobby' | 'studio' | 'night' | 'forest' | 'sunset';
      /** blur 配置。 */
      blur?: number;
    };
  };
  /** 相机/视角配置。 */
  camera?: {
    /** 视场角。 */
    fov?: number;
    /** 位置。 */
    position?: [number, number, number];
    /** 相机目标点。 */
    target?: [number, number, number];
    /** 视角交互和自动旋转。 */
    controls?: {
      /** enable 配置。 */
      enable?: boolean;
      /** 是否允许交互。 */
      interactive?: boolean;
      /** 是否自动旋转。 */
      autoRotate?: boolean;
      /** 自动旋转速度。 */
      autoRotateSpeed?: number;
      /** 是否启用阻尼。 */
      enableDamping?: boolean;
    };
  };
  /** lights 配置。 */
  lights?: {
    /** ambient 配置。 */
    ambient?: {
      /** intensity 配置。 */
      intensity?: number;
      /** 颜色。 */
      color?: string;
    };
    /** directional 配置。 */
    directional?: {
      /** intensity 配置。 */
      intensity?: number;
      /** 颜色。 */
      color?: string;
      /** 位置。 */
      position?: [number, number, number];
    };
  };
  /** display 配置。 */
  display?: {
    /** 模式。 */
    mode?: 'standard' | 'wireframe' | 'clay';
    /** 缩放比例。 */
    scale?: number;
    /** 是否自动居中。 */
    autoCenter?: boolean;
  };
  /** 模型自带动画。 */
  animation?: {
    enabled?: boolean;
    speed?: number;
  };
}`.trim();
        },
    };
}

export function createThreeModelPlugin(): Plugin {
    return {
        id: '3d-model',
        name: '3D 模型查看器',
        description: '在画布中加载并展示三维模型。',
        logo: {type: 'icon', name: 'IconCube'},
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
