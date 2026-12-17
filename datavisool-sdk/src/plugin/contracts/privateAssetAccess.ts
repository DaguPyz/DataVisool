/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {createServiceKey, type ServiceType} from '../../plugin.js';

export type LibraryResource = 'IMAGE' | 'VIDEO' | 'MODEL' | 'FONT' | 'COMPONENT' | 'SCRIPT';
export interface ResourceImpact {
    projects: number;
    templates: number;
    releases: number;
}
export interface PrivateAssetAccess {
    prepare(): Promise<void>;
    impact(type: LibraryResource, ids: readonly string[], signal?: AbortSignal): Promise<ResourceImpact>;
}

export const privateAssetAccessKey = createServiceKey<PrivateAssetAccess>('privateAssetAccess');

declare module '../../plugin.js' {
    interface PluginServices {
        privateAssetAccess: ServiceType<typeof privateAssetAccessKey>;
    }
}
