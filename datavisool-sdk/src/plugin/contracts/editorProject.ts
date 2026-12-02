/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginStopParticipant} from '../Plugin.js';
import type {IDesignerManager} from '../../types.js';
import type {DesignerProjectSession, DesignerProjectSnapshot, DesignerWorkspaceIdentity} from './designerRuntime.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export type EditorReleaseType = 'OVERWRITE' | 'INCREMENT';
export type EditorProjectSaveState = 'idle' | 'saving' | 'saved' | 'failed';

export interface EditorProjectSaveStatusSnapshot {
    readonly saving: boolean;
    readonly saveState: EditorProjectSaveState;
    readonly latestSaveTime: string;
}

export interface EditorProjectSaveStatus {
    read(): EditorProjectSaveStatusSnapshot;
    subscribe(listener: () => void): () => void;
}

export interface EditorReleaseOptions {
    readonly releaseType: EditorReleaseType;
    readonly encrypt: boolean;
    readonly password: string;
    readonly expirationDays?: number;
}

export type EditorProjectOperation = 'save' | 'import' | 'export';
export type EditorProjectWriteQueue = <T>(write: () => Promise<T>) => Promise<T | undefined>;

export interface EditorProjectSaveScope {
    readonly project: DesignerProjectSession;
    readonly enqueue: EditorProjectWriteQueue;
    canEdit(): boolean;
    isReplaced(id: string): boolean;
}

export interface EditorProjectSaveSession {
    readonly status: EditorProjectSaveStatus;
    save(switchingWorkspace?: boolean): Promise<boolean>;
    saveThrottled(): void;
    resetStatus(): void;
    close(): void;
}

export type EditorProjectSaveFactory = (scope: EditorProjectSaveScope) => EditorProjectSaveSession | undefined;
export type EditorProjectSavePreparation = () => Promise<EditorProjectSaveFactory>;

export interface EditorProjectAutoSaveScope {
    readonly rootProjectId: string;
    readonly project: DesignerProjectSession;
    canEdit(): boolean;
    restoreWorkspace(id: string | undefined, data: IDesignerManager, signal: AbortSignal): Promise<boolean>;
}

export type EditorProjectAutoSaveStart = (scope: EditorProjectAutoSaveScope) => () => void;

export interface EditorProjectImportRequest {
    readonly projectId: string;
    readonly enqueue: EditorProjectWriteQueue;
    /** Call within the write queue after the import has been applied. */
    markImported(): void;
}

export interface EditorProjectExportRequest {
    readonly snapshot: DesignerProjectSnapshot;
    readonly remoteComponentPaths: Readonly<Record<string, string>>;
}

export interface EditorProjectPublishRequest {
    readonly snapshot: DesignerProjectSnapshot;
    readonly remoteComponentPaths: Readonly<Record<string, string>>;
    readonly options: EditorReleaseOptions;
    readonly enqueue: EditorProjectWriteQueue;
}

export type EditorProjectTransfer<Request, Result = void> =
    (request: Request, signal: AbortSignal) => Promise<Result | undefined>;

export interface EditorProjectTransferRegistration extends PluginStopParticipant {
    dispose(): void;
}

export interface EditorProjectActions {
    readonly rootProjectId: string;
    canEdit?(): boolean;
    hasOperation(operation: EditorProjectOperation): boolean;
    readonly saveStatus: EditorProjectSaveStatus;
    readWorkspace(): DesignerWorkspaceIdentity | undefined;
    switchWorkspace(id: string): Promise<void>;
    onWorkspaceDeleted(id: string): Promise<void>;
    renameWorkspace(id: string, name: string): void;
    start(): void;
    save(): Promise<boolean>;
    saveThrottled(): void;
    openPreview(): Promise<void>;
    publish(options: EditorReleaseOptions, signal: AbortSignal): Promise<string | undefined>;
    importProject(): void;
    exportProject(): void;
    close(): void;
}

export type EditorProjectActionsFactory = (id: string, project: DesignerProjectSession) => EditorProjectActions;

export interface EditorProjectFeature {
    readonly createActions: EditorProjectActionsFactory;
}

export interface EditorProjectService {
    prepare(): Promise<EditorProjectFeature>;
    registerSave(prepare: EditorProjectSavePreparation): () => void;
    registerAutoSave(start: EditorProjectAutoSaveStart): () => void;
    registerImport(transfer: EditorProjectTransfer<EditorProjectImportRequest>): EditorProjectTransferRegistration;
    registerExport(transfer: EditorProjectTransfer<EditorProjectExportRequest>): EditorProjectTransferRegistration;
    registerPublish(transfer: EditorProjectTransfer<EditorProjectPublishRequest, string>): EditorProjectTransferRegistration;
}

export const editorProjectKey = createServiceKey<EditorProjectService>('editorProject');

declare module '../../plugin.js' {
    interface PluginServices {
        editorProject: ServiceType<typeof editorProjectKey>;
    }
}
