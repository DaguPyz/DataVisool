/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createServiceKey, type Plugin, type PluginRuntimeStatus, type ServiceType} from '../../plugin.js';
import type {PluginManifest} from '../../plugin-package.js';
import type {BackendRequestOptions} from './backendRequest.js';

export type PluginDeclaration = Pick<Plugin, 'id' | 'name' | 'description' | 'logo' | 'category' | 'version' | 'requires' | 'runtimeRequires' | 'provides'>;

export interface InstalledAppPlugin {
    readonly pluginId: string;
    readonly pluginVersion: string;
    readonly enabled: boolean;
    readonly manifest: PluginManifest;
    readonly entryUrl: string;
    readonly createTime: string;
}

/** The application entry point binds these operations to its running Visloom instance. */
export interface PluginRegistrationHost {
    getStartupPlugins(): readonly PluginDeclaration[];
    getStopBlockers(id: string): readonly string[];
    stopPlugin(id: string): Promise<void>;
    subscribePluginStatus(listener: (statuses: readonly PluginRuntimeStatus[]) => void): () => void;
    registerPlugin(plugin: Plugin): Promise<PluginRuntimeStatus>;
    getPluginStatus(id: string): PluginRuntimeStatus | undefined;
}

export interface AppPluginLoaderService {
    restoreEnabled(): Promise<void>;
    install(file: File): Promise<PluginRuntimeStatus>;
    enable(id: string): Promise<PluginRuntimeStatus>;
    getEntryError(id: string): Error | undefined;
    getStartupPlugins(): readonly PluginDeclaration[];
    listInstalled(options?: Pick<BackendRequestOptions, 'signal' | 'suppressErrorMessage'>): Promise<readonly InstalledAppPlugin[]>;
    getRuntimeStatus(id: string, source: 'builtin' | 'installed'): PluginRuntimeStatus | undefined;
    getRegistrationError(id: string): Error | undefined;
    subscribeRuntime(listener: () => void): () => void;
    subscribeInstallations(listener: () => void): () => void;
    retry(id: string): Promise<PluginRuntimeStatus>;
    update(id: string, file: File): Promise<void>;
    disable(id: string): Promise<void>;
    uninstall(id: string): Promise<void>;
}

export const appPluginLoaderKey = createServiceKey<AppPluginLoaderService>('appPluginLoader');

declare module '../../plugin.js' {
    interface PluginServices {
        appPluginLoader: ServiceType<typeof appPluginLoaderKey>;
    }
}
