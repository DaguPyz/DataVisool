/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType} from 'react';
import type {AnchorPointType, ILayerItem, IMQTTConfig, IWebSocketConfig, NodeInfoType, UpdateOptions} from '../../types.js';

export interface BPConditionNodeConfig extends NodeInfoType {
    handler?: string;
}

export interface BPGlobalVariableConfig extends NodeInfoType {}

export interface BPLogicalProcessNodeConfig extends NodeInfoType {
    handler?: string;
}

export interface BPMqttNodeConfig extends NodeInfoType {
    nodeConfig: IMQTTConfig;
}

export interface BPPopupBoxNodeConfig extends NodeInfoType {
    nodeId: string;
    title: string;
    titleColor: string;
    background: string;
}

export interface BPTimerNodeConfig extends NodeInfoType {
    interval?: number;
    loop?: boolean;
}

export interface BPVisibleNodeConfig extends NodeInfoType {
    nodeConfig: {nodeIds: string[]};
}

export interface BPWebSocketNodeConfig extends NodeInfoType {
    nodeConfig: IWebSocketConfig;
}

/** Narrow controller shape consumed by editor-owned blueprint views. */
export interface EditorBlueprintNodeController {
    getConfig(): NodeInfoType | null;
    getNodeInfo(nodeId?: string): NodeInfoType | null;
    update(config: object, options?: UpdateOptions): void;
    subscribe(listener: () => void): () => void;
    destroy(): void;
}

/** Narrow write/read API passed to a node's private configuration view. */
export type EditorBlueprintNodeConfigFacade = Pick<
    EditorBlueprintNodeController,
    'getConfig' | 'update' | 'subscribe'
>;

export interface BlueprintNodeConfigProps {
    readonly controller: EditorBlueprintNodeConfigFacade;
    readLayers(): Readonly<Record<string, Pick<ILayerItem, 'id' | 'name'>>>;
}

export interface BlueprintNodeEditorPresentation {
    readonly name: string;
    readonly order: number;
    readonly color: string;
    readonly icon: ComponentType<{size?: number}>;
    readonly libraryIcon?: ComponentType<{size?: number}>;
    readonly editableTitle?: boolean;
    readonly BasicConfigView: ComponentType<BlueprintNodeConfigProps>;
    readonly ConfigView?: ComponentType<BlueprintNodeConfigProps>;
}

/** Scene-bound metadata reader passed as DTO; it never exposes a host Manager. */
export interface DesignerBlueprintNodeMetadataContext {
    isActive(): boolean;
    readNodeInfo(type: 'BPLayerNode' | 'BPGlobalVariableNode', nodeId: string): NodeInfoType | null;
}

/** A stable persisted layout type mapped to a runtime controller factory. */
export interface DesignerBlueprintNodeDefinition {
    readonly type: string;
    readonly editor?: BlueprintNodeEditorPresentation;
    createController(config?: NodeInfoType, metadata?: DesignerBlueprintNodeMetadataContext): EditorBlueprintNodeController;
}

export interface DesignerBlueprintNodeRegistry {
    get(type: string): DesignerBlueprintNodeDefinition | undefined;
    list(): readonly DesignerBlueprintNodeDefinition[];
    /** A subscribed registry returns the same list until a definition changes. */
    subscribe?(listener: () => void): () => void;
}

export interface BlueprintNodeRuntimeScene {
    readLayers(): Readonly<Record<string, Readonly<ILayerItem>>>;
    setLayerVisible(id: string, visible: boolean): void;
    /** Mount a separate view of a project layer and return its unmount callback. */
    mountLayer(id: string, container: HTMLElement): () => void;
}

export interface BlueprintNodeStartContext {
    /** True while the same scene and node are owned, including during a temporary pause. */
    isCurrent(): boolean;
    isActive(): boolean;
    emit(output: string, value: unknown): void;
}

export interface BlueprintNodeExecutionContext {
    /** Short anchor key, for example 'subscribe' in 'node-id:subscribe:0'. */
    readonly anchorId: string;
    readonly anchorType: AnchorPointType;
    readonly scene: BlueprintNodeRuntimeScene;
    isActive(): boolean;
    /** Continue the same execution along an output anchor of this node. */
    emit(output: string, value: unknown): void;
}

export interface BlueprintNodeRuntimeController extends EditorBlueprintNodeController {
    execute(context: BlueprintNodeExecutionContext, value: unknown): void;
    /** Start node-specific effects after the scene's startup event. */
    start?(context: BlueprintNodeStartContext): void;
    stop?(): void;
}

export interface BlueprintNodeContribution {
    /** Persisted layout type. The plugin ID is independent of this key. */
    readonly type: string;
    readonly editor: BlueprintNodeEditorPresentation;
    loadController(): Promise<(config?: NodeInfoType) => BlueprintNodeRuntimeController>;
}

export interface BlueprintNodeRegistrationService {
    register(node: BlueprintNodeContribution): () => void;
}

declare module '../../plugin.js' {
    interface PluginServices {
        blueprintNodes: BlueprintNodeRegistrationService;
    }
}
