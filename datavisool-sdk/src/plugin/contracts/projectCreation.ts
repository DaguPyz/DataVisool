/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

export interface ProjectCreationService {
    /** Open the creation form. Resolve to the project ID on success or null when dismissed or unavailable. */
    open(signal?: AbortSignal): Promise<string | null>;
}

declare module '../../plugin.js' {
    interface PluginServices {
        projectCreation: ProjectCreationService;
    }
}
