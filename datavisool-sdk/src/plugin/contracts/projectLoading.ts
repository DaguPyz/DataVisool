/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {APIConfig, IProject} from '../../types.js';
import type {DesignerCatalogComponent} from './designerCatalog.js';
import type {DesignerProjectSession, DesignerRuntimeMode, DesignerSessionFactory} from './designerRuntime.js';

export interface DesignerProjectLoaderService {
    prepare(): Promise<DesignerSessionFactory>;
}

export interface DesignerComponentDataAccess {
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
}

export interface DesignerProjectLoadingStrategy {
    readonly mode: DesignerRuntimeMode;
    readonly componentData: 'saved' | 'live';
    open(id: string, options: DesignerProjectLoadOptions):
        DesignerProjectInput | null | Promise<DesignerProjectInput | null>;
}

export interface ProjectLoadingService {
    registerProjectLoader(strategy: DesignerProjectLoadingStrategy): DesignerProjectLoaderService & {dispose(): void};
    prepare(mode: DesignerRuntimeMode): Promise<DesignerSessionFactory>;
}

/** The renderer applies resources and project data to one canvas. The framework orders and cancels the work. */
export interface ProjectLoadTarget {
    begin(signal: AbortSignal): void;
    release(): void;
    installFonts(fonts: readonly {name: string; url: string}[], listInEditor: boolean): void;
    appendDynamicScript(url: string): Promise<void>;
    installRemoteComponent(url: string, documentation?: DesignerCatalogComponent['aiDocumentation']): Promise<unknown>;
    scanComponents(): void;
    scanBPController(): Promise<void>;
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

export interface ManagedProjectSession extends DesignerProjectSession {
    pauseForStop(): void;
    prepareForStop(): Promise<void>;
    cancelStop(): void;
}

export interface DesignerProjectHostService {
    prepare(binding: ProjectLoadBinding): Promise<() => ManagedProjectSession>;
}

declare module '../../plugin.js' {
    interface PluginServices {
        projectLoading: ProjectLoadingService;
        designerProjectHost: DesignerProjectHostService;
        editProjectLoader: DesignerProjectLoaderService;
        previewProjectLoader: DesignerProjectLoaderService;
        releaseProjectLoader: DesignerProjectLoaderService;
    }
}
