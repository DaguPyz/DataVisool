/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, CSSProperties, ReactNode} from 'react';
import type {AbstractDesignerController, AbstractDesignerDefinition} from '../../core.js';
import type {ConfigPanelProps} from '../../host.js';
import type {
    BaseInfoType, ComponentAiFeatureInfo, ComponentBaseProps, DesignerMode, EventInfo, IDesignerManager, IThemeItem,
} from '../../types.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface DesignerLayerRenderMount {
    readonly config: ComponentBaseProps;
    readonly signal: AbortSignal;
    /** Dispatch a blueprint event for this layer and its current loop instance. The view emits its own loaded event. */
    emit(event: string, data?: unknown): void;
}

export interface DesignerLayerRendererProps {
    readonly children?: ReactNode;
    readonly hidden?: boolean;
    readonly mode: DesignerMode;
    /** Bind a controller to the layer. Return the cleanup from the view's mounting effect. */
    mount(controller: AbstractDesignerController, initialize: (mount: DesignerLayerRenderMount) => Promise<void> | void): () => void;
}

export interface DesignerLayerRenderer {
    readonly definition: AbstractDesignerDefinition;
    readonly View: ComponentType<DesignerLayerRendererProps>;
}

export interface DesignerComponentCanvas {
    readSize(): {width?: number; height?: number};
    readFilterStyle(): CSSProperties;
    render(): ReactNode;
}

export interface DesignerRepeatedCanvas extends Omit<DesignerComponentCanvas, 'render'> {
    render(index: number): ReactNode;
    snapshot(): IDesignerManager;
    isEffectActive(): boolean;
    /** Update the rendered children at this index. Returns false if a child is still mounting or the update was superseded. */
    updateItemData(index: number, data: unknown, isCurrent: () => boolean): Promise<boolean>;
    watchItemLoads(): () => void;
    dispose(): void;
}

/** Operations scoped to a single hosted component and its owning project. */
export interface DesignerComponentCanvasHost {
    readonly mode: DesignerMode;
    createRepeatedCanvas(data: IDesignerManager, identity: {id: string; name: string}): DesignerRepeatedCanvas;
    openReferencedCanvas(projectId: string, signal: AbortSignal): Promise<DesignerComponentCanvas>;
}

export interface DesignerHostedComponent<C extends AbstractDesignerController = AbstractDesignerController> {
    readonly definition: AbstractDesignerDefinition<C>;
    readonly emitsLoaded?: boolean;
    bindCanvas(controller: C, host: DesignerComponentCanvasHost): void;
}

export interface DesignerReactViewProps {
    readonly config: Readonly<ComponentBaseProps>;
    emit(eventId: string): void;
}

export interface DesignerReactComponent {
    readonly baseInfo: Readonly<BaseInfoType>;
    readonly thumbnail: string | null;
    readonly events: readonly EventInfo[];
    createInitialConfig(): ComponentBaseProps;
    loadView(): Promise<{default: ComponentType<DesignerReactViewProps>}>;
    loadStylePanel(): Promise<{default: ComponentType<ConfigPanelProps>}>;
    getThemePatch?(config: Readonly<ComponentBaseProps>, theme: IThemeItem): ComponentBaseProps | undefined;
    getAiFeatureInfo?(): ComponentAiFeatureInfo;
    getAiStylePromptTs?(): string;
}

export interface DesignerLayerRenderersService {
    /** Register a view for the definition's component key. The runtime renders its children first. */
    register(renderer: DesignerLayerRenderer): () => void;
    /** Register a component that uses the standard layer wrapper and owns one or more embedded canvases. */
    registerComponent<C extends AbstractDesignerController>(component: DesignerHostedComponent<C>): () => void;
    /** Register a component that uses the standard controller and loads its views on demand. */
    registerReactComponent(component: DesignerReactComponent): () => Promise<void>;
}

export const designerLayerRenderersKey = createServiceKey<DesignerLayerRenderersService>('designerLayerRenderers');

declare module '../../plugin.js' {
    interface PluginServices {
        designerLayerRenderers: ServiceType<typeof designerLayerRenderersKey>;
    }
}
