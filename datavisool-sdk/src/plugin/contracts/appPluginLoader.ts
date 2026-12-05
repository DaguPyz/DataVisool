/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createServiceKey, type Plugin, type PluginRuntimeStatus, type ServiceType} from '../../plugin.js';

/** The application entry point binds these operations to its running Visloom instance. */
export interface PluginRegistrationHost {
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
}

export const appPluginLoaderKey = createServiceKey<AppPluginLoaderService>('appPluginLoader');

declare module '../../plugin.js' {
    interface PluginServices {
        appPluginLoader: ServiceType<typeof appPluginLoaderKey>;
    }
}
