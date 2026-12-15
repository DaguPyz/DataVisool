/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType} from 'react';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface DynamicScriptListProps {
    readonly projectId?: string;
    readonly title?: string;
    readonly variant?: 'resource';
}

export interface DynamicScriptResource {
    readonly name: string;
    readonly url: string;
    /** Local resources can be snapshotted without executing them in the workbench. */
    readText?(signal: AbortSignal): Promise<string>;
}

export interface DynamicScriptsService {
    /** Render the script manager for a project or for the workbench resource library. */
    readonly ScriptList: ComponentType<DynamicScriptListProps>;
    /** List accessible script references without installing them into the document. */
    listResources?(signal: AbortSignal): Promise<readonly DynamicScriptResource[]>;
}

export const dynamicScriptsKey = createServiceKey<DynamicScriptsService>('dynamicScripts');

declare module '../../plugin.js' {
    interface PluginServices {
        dynamicScripts: ServiceType<typeof dynamicScriptsKey>;
    }
}
