/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {AbstractDesignerDefinition} from '../../core.js';
import type {APIConfig, ClazzTemplate, IProject} from '../../types.js';
import type {DesignerCatalogComponent} from './designerCatalog.js';
import type {
    DesignerEditingWorkspace, DesignerProjectSession, DesignerRuntimeMode, DesignerSessionFactory,
} from './designerRuntime.js';
import type {DesignerProjectModel} from './designerModel.js';
import type {
    DesignerManagedEditingWorkspace, DesignerNavigationScene, DesignerSceneNavigation, DesignerWorkspaceCanvas, DesignerWorkspaceRuntime,
} from './designerSession.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface DesignerProjectLoaderService {
    prepare(): Promise<DesignerSessionFactory>;
}

export interface ReleaseScope {
    readonly mainReleaseId: string;
    readonly contentRevision: number;
}

export interface DesignerComponentDataAccess {
    readonly releaseScope?: ReleaseScope;
    getCommonApi(id?: string): Promise<APIConfig | null>;
    executeDatabase(query: {
        targetDb?: string;
        sql: string;
        runtimeDataSourceId?: string;
        readVariables(): Record<string, unknown>;
    }): Promise<unknown>;
}

/** One project's data and resources, scoped to a single load (including embedded screens). */
export interface DesignerProjectInput {
    readProject(): IProject | null | Promise<IProject | null>;
    readonly dataAccess: DesignerComponentDataAccess;
    readonly bundledResources?: {
        readonly fonts: readonly {name: string; url: string}[];
        readonly scripts: readonly string[];
        readonly components: readonly string[];
    };
    /** Encrypted credential exposed to legacy components on a published page. */
    readonly releasePassword?: {encryptedData: string; encryptedAesKey: string; iv: string} | null;
}

export interface DesignerProjectLoadOptions {
    readonly signal: AbortSignal;
    readonly password?: string;
    readonly referenced: boolean;
    readonly releaseScope?: ReleaseScope;
    readonly onAccessExpired?: () => void;
}

export interface DesignerProjectLoadingStrategy {
    readonly mode: DesignerRuntimeMode;
    readonly componentData: 'saved' | 'live';
    open(id: string, options: DesignerProjectLoadOptions):
        DesignerProjectInput | null | Promise<DesignerProjectInput | null>;
}

export interface ProjectLoadingService {
    registerProjectLoader(
        strategy: DesignerProjectLoadingStrategy,
        host?: DesignerProjectHostService,
    ): DesignerProjectLoaderService & {dispose(): void};
    prepare(mode: DesignerRuntimeMode): Promise<DesignerSessionFactory>;
}

export type ProjectComponentDefinition = ClazzTemplate<AbstractDesignerDefinition>;

export interface RemoteProjectComponent {
    readonly id: string;
    readonly url: string;
    readonly documentInfo?: DesignerCatalogComponent['aiDocumentation'];
}

/** The renderer receives loaded data and component definitions for one canvas. */
export interface ProjectLoadTarget {
    begin(): void;
    release(): void;
    setEditorFontNames(names: readonly string[]): void;
    registerBuiltinComponent(definition: ProjectComponentDefinition): void;
    registerRemoteComponent(definition: ProjectComponentDefinition, resource: RemoteProjectComponent): void;
    installProject(project: IProject, access: DesignerComponentDataAccess): Promise<void>;
    activateProject(id: string, password: DesignerProjectInput['releasePassword']): void;
    notifyLoaded(): void;
}

export interface ProjectLoadOperation {
    load(id: string, options: Omit<DesignerProjectLoadOptions, 'signal'>): Promise<void>;
    cancel(): void;
}

/** Each root or embedded canvas gets its own cancellable load using the same scene strategy. */
export interface ProjectLoadBinding extends DesignerProjectLoadingStrategy {
    createLoad(target: ProjectLoadTarget): ProjectLoadOperation;
}

/** Runtime-owned canvas session to which project-loading attaches the public load operation. */
export interface ManagedProjectSession extends Omit<DesignerProjectSession, 'load'> {
    readonly loadTarget: ProjectLoadTarget;
    beforeProjectLoad(): void;
    afterProjectLoad(): void;
    pauseForStop(): void;
    prepareForStop(): Promise<void>;
    cancelStop(): void;
}

export interface DesignerProjectHostService {
    prepare(binding: ProjectLoadBinding): Promise<() => ManagedProjectSession>;
}

export interface DesignerProjectEditOptions {
    createModel(): DesignerProjectModel;
    createNavigation<Scene extends DesignerNavigationScene>(): DesignerSceneNavigation<Scene>;
    createWorkspace<Canvas extends DesignerWorkspaceCanvas>(host: DesignerWorkspaceRuntime<Canvas>): DesignerManagedEditingWorkspace;
    onClose(workspace: DesignerEditingWorkspace): void;
}

export interface DesignerRuntimeProjectHostService extends DesignerProjectHostService {
    prepareEditing(
        binding: ProjectLoadBinding,
        options: DesignerProjectEditOptions,
    ): Promise<() => ManagedProjectSession>;
}

export const projectLoadingKey = createServiceKey<ProjectLoadingService>('projectLoading');
export const designerProjectHostKey = createServiceKey<DesignerRuntimeProjectHostService>('designerProjectHost');
export const editProjectLoaderKey = createServiceKey<DesignerProjectLoaderService>('editProjectLoader');
export const previewProjectLoaderKey = createServiceKey<DesignerProjectLoaderService>('previewProjectLoader');
export const releaseProjectLoaderKey = createServiceKey<DesignerProjectLoaderService>('releaseProjectLoader');

declare module '../../plugin.js' {
    interface PluginServices {
        projectLoading: ServiceType<typeof projectLoadingKey>;
        designerProjectHost: ServiceType<typeof designerProjectHostKey>;
        editProjectLoader: ServiceType<typeof editProjectLoaderKey>;
        previewProjectLoader: ServiceType<typeof previewProjectLoaderKey>;
        releaseProjectLoader: ServiceType<typeof releaseProjectLoaderKey>;
    }
}
