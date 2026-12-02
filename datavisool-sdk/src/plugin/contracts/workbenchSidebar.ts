/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import { createServiceKey, type ServiceType, type PluginStopParticipant } from '../../plugin.js';

export interface WorkbenchAccountEntry {
    readonly pageKey: string;
    readonly label: string;
}

export interface WorkbenchSidebarService {
    /** Register entries in the account dropdown before UI mount. */
    registerAccountEntries(entries: readonly WorkbenchAccountEntry[]): PluginStopParticipant & {dispose(): void};
}

export const workbenchSidebarKey = createServiceKey<WorkbenchSidebarService>('workbenchSidebar');

declare module '../../plugin.js' {
    interface PluginServices {
        workbenchSidebar: ServiceType<typeof workbenchSidebarKey>;
    }
}
