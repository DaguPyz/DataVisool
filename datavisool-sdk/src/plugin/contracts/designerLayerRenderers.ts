/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, CSSProperties, FunctionComponent, ForwardRefExoticComponent, ReactNode, RefAttributes} from 'react';
import type {AbstractDesignerController, AbstractDesignerDefinition, DesignerController, MenuInfo} from '../../core.js';
import type {ConfigPanelProps} from '../../host.js';
import type {
    BaseInfoType, ComponentAiFeatureInfo, ComponentBaseProps, DesignerMode, EventInfo, IDesignerManager, IThemeItem, UpdateOptions,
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
    emit(eventId: string, data?: unknown): void;
}

export interface DesignerReactComponentInstance<C extends ComponentBaseProps, V> {
    readonly config: C | null;
    readonly view: V | null;
    readonly container: HTMLElement | null;
    readonly mode: DesignerMode | undefined;
    update(patch: Partial<C>, options?: UpdateOptions): void;
    changeData(data: unknown, ...args: unknown[]): void;
    commitText(value: string): boolean;
}

export interface DesignerReactComponentEffects {
    mounted?(): void;
    rendered?(): void;
    visibilityChanged?(visible: boolean): void;
    dispose?(): void;
}

export type DesignerReactConfigPanel = {
    readonly key: string;
    /** Omit menu to supply content for a menu that the host already provides. */
    readonly menu?: Readonly<Omit<MenuInfo, 'key'>>;
} & (
    | {readonly View: ComponentType<ConfigPanelProps>; readonly load?: never}
    | {readonly View?: never; load(): Promise<{default: ComponentType<ConfigPanelProps>}>}
);

/** The object exposed by the mounted React view and stored by the canvas host. */
export interface DesignerReactController extends DesignerController {
    startViewEffects(): void;
    runBlueprintAction?(id: string, value: unknown): void;
    changeData(data: unknown, ...args: unknown[]): void;
    setBaseTextContentAction(action: ((value: string) => boolean) | undefined): void;
}

export interface DesignerReactMountProps {
    readonly config: ComponentBaseProps;
    readonly container: HTMLElement;
    readonly mode: DesignerMode;
    readonly eventIds: readonly string[];
    readonly behavior: DesignerReactViewBehavior<any, any>;
    emit(eventId: string, data?: unknown): void;
}

export type DesignerReactView = ForwardRefExoticComponent<DesignerReactMountProps & RefAttributes<DesignerReactController>>;

export interface DesignerReactComponent<C extends ComponentBaseProps = ComponentBaseProps, V = unknown>
    extends DesignerReactViewBehavior<C, V> {
    readonly baseInfo: Readonly<BaseInfoType>;
    readonly thumbnail: string | null;
    readonly events: readonly EventInfo[];
    /** The declaration order determines the order of component-provided menus. */
    readonly configPanels?: readonly DesignerReactConfigPanel[];
    createInitialConfig(): C;
    /** Plain function views receive config and emit. The host supplies their canvas controller. */
    loadView(): Promise<{default: DesignerReactView | FunctionComponent<DesignerReactViewProps>}>;
    getAiFeatureInfo?(): ComponentAiFeatureInfo;
    getAiStylePromptTs?(): string;
}

export interface DesignerBlueprintPort {
    /** Stable across label changes. Must be unique in its direction and contain no colon. */
    readonly id: string;
    readonly name: string;
}

export interface DesignerReactViewBehavior<C extends ComponentBaseProps, V> {
    /** Additional ports declared by an instance. Reading them must not execute user code. */
    readonly blueprint?: {
        ports(config: Readonly<C>): {
            readonly actions: readonly DesignerBlueprintPort[];
            readonly events: readonly DesignerBlueprintPort[];
        };
        run(view: V, id: string, value: unknown): void;
    };
    /** Ref views receive spread configuration or their declared props. Other views receive config and emit. */
    readonly viewProps?: 'config' | ((instance: DesignerReactComponentInstance<C, V>, emit: DesignerReactMountProps['emit']) => object);
    readonly visibility?: 'view';
    updateView?(view: V, config: C, patch: Partial<C>, instance: DesignerReactComponentInstance<C, V>): void;
    bindViewEvents?(view: V, handlers: Record<string, (...args: any[]) => void>): void;
    readonly viewEvents?: readonly string[];
    readonly eventPayloads?: Readonly<Record<string, (...args: any[]) => unknown>>;
    readonly changesData?: true | ((instance: DesignerReactComponentInstance<C, V>, data: any, ...args: any[]) => void);
    normalizeConfig?(config: C): C;
    createEffects?(instance: DesignerReactComponentInstance<C, V>): DesignerReactComponentEffects;
    readonly editableText?: boolean;
    getThemePatch?(config: Readonly<C>, theme: IThemeItem): Partial<C> | undefined;
}

export interface DesignerLayerRenderersService {
    /** Register a view for the definition's component key. The runtime renders its children first. */
    register(renderer: DesignerLayerRenderer): () => void;
    /** Register a component that uses the standard layer wrapper and owns one or more embedded canvases. */
    registerComponent<C extends AbstractDesignerController>(component: DesignerHostedComponent<C>): () => void;
    /** Register a component that exposes its instance through a React ref and loads its view on demand. */
    registerReactComponent<C extends ComponentBaseProps, V>(component: DesignerReactComponent<C, V>): () => Promise<void>;
}

export const designerLayerRenderersKey = createServiceKey<DesignerLayerRenderersService>('designerLayerRenderers');

declare module '../../plugin.js' {
    interface PluginServices {
        designerLayerRenderers: ServiceType<typeof designerLayerRenderersKey>;
    }
}
