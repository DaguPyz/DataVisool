/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {
    DesignerAiDraftChange, DesignerAiDraftRenderer, DesignerEditingScene, DesignerEditingWorkspace, DesignerInspectorDomainHost,
    DesignerLayerModelChangedEvent, DesignerProjectSnapshot,
    DesignerWorkspaceIdentity,
} from './designerRuntime.js';
import type {EditorInspectorDomain} from './editorInspector.js';
import type {DesignerComponentDataAccess, DesignerProjectHostService} from './projectLoading.js';
import type {DesignerBlueprintChangeEvent} from './designerBlueprint.js';
import type {DesignerScene, IDesignerManager} from '../../types.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface DesignerNavigationScene {
    readonly scene: DesignerScene | null;
}

/** The active render path selected by one project editing session. */
export interface DesignerSceneNavigation<Scene extends DesignerNavigationScene> {
    readonly managerStack: readonly Scene[];
    readonly currentManager: Scene | null;
    readonly currentFinalManager: Scene | null;
    readonly sceneVersion: number;
    resetManagerStack(manager: Scene, isMainManager?: boolean, scene?: DesignerScene): void;
    setCurrentManager(manager: Scene, isMainManager?: boolean, scene?: DesignerScene): void;
    pushManager(manager: Scene): void;
    popManager(): Scene | null;
    clear(): void;
}

export interface DesignerWorkspaceCanvas extends DesignerNavigationScene {
    readonly id: string | null;
    readonly name: string | null;
}

export interface DesignerWorkspaceEvents {
    workspaceChanged(workspace: DesignerWorkspaceIdentity): void;
    blueprintChanged(event: DesignerBlueprintChangeEvent): void;
    layerChanged(event: DesignerLayerModelChangedEvent): void;
}

export interface DesignerManagedEditingWorkspace extends DesignerEditingWorkspace {
    activateLoadedRoot(): void;
    getProjectId(): string | undefined;
    getSnapshot(scope?: 'active' | 'root'): DesignerProjectSnapshot | undefined;
    dispose(): void;
}

/** Runtime operations for canvas handles selected by the editing session. */
export interface DesignerWorkspaceRuntime<Canvas extends DesignerWorkspaceCanvas> {
    readonly navigation: DesignerSceneNavigation<Canvas>;
    readonly loaded: boolean;
    readRoot(): Canvas;
    setRoot(canvas: Canvas): void;
    readSnapshot(canvas: Canvas): IDesignerManager;
    ownsEditor(): boolean;
    canWrite(): boolean;
    showCanvas(canvas: Canvas): void;
    createCanvas(scene: DesignerScene, data: IDesignerManager, access?: DesignerComponentDataAccess): Canvas;
    disposeCanvas(canvas: Canvas): void;
    renameCanvas(canvas: Canvas, name: string): void;
    readNestedCanvas(parent: Canvas, layerId: string): {canvas: Canvas; seedSampleData(): void} | undefined;
    readNestedLayerId(parent: Canvas, child: Canvas): string | undefined;
    createEditingScene(
        canvas: Canvas, version: number, isActive: () => boolean, canWrite: () => boolean,
        events: DesignerWorkspaceEvents,
    ): {scene: DesignerEditingScene; dispose(): void};
    trackOperation<T>(operation: Promise<T>): Promise<T>;
}

export interface DesignerSessionService {
    prepareProject: DesignerProjectHostService['prepare'];
    readEditingScene(): DesignerEditingScene | undefined;
    prepareInspectorDomain(host: DesignerInspectorDomainHost, signal?: AbortSignal): Promise<EditorInspectorDomain>;
    prepareAiDraftRenderer(
        scope: DesignerWorkspaceIdentity,
        sceneVersion: number,
        signal: AbortSignal,
        onDraftChanged: (change: DesignerAiDraftChange) => void,
    ): Promise<DesignerAiDraftRenderer>;
}

export const designerSessionKey = createServiceKey<DesignerSessionService>('designerSession');

declare module '../../plugin.js' {
    interface PluginServices {
        designerSession: ServiceType<typeof designerSessionKey>;
    }
}
