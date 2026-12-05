/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import {createServiceKey, type ServiceType, type PluginStopParticipant} from '../../plugin.js';
import type {NavigationMenuEntry} from './navigation.js';
import type {RouteLocation} from './router.js';

interface WorkbenchPageContext {
    readonly location: RouteLocation;
}

type PageRender = (context: WorkbenchPageContext) => ReactNode;
type DetailRender = (context: WorkbenchPageContext & {readonly id: string}) => ReactNode;

export type WorkbenchPageDefinition = {
    /** The stable URL segment and menu key. */
    readonly key: string;
    readonly aliases?: readonly string[];
} & (
    | {
        readonly render: PageRender;
        readonly renderDetail?: DetailRender;
        readonly menu?: Omit<NavigationMenuEntry, 'pageKey'>;
    }
    | {
        readonly render?: never;
        readonly renderDetail: DetailRender;
        readonly menu?: never;
    }
);

export interface WorkbenchPagesService {
    /** Register a page during activation. Pages installed after mounting can be removed from the running workbench. */
    registerPage(page: WorkbenchPageDefinition): PluginStopParticipant & {dispose(): void};
    /** Notify mounted views when a page or alias is registered or removed. */
    subscribe(listener: () => void): () => void;
    /** Stable snapshot until the next page change. */
    getMenuEntries(): readonly NavigationMenuEntry[];
    getPageKey(location: RouteLocation | undefined): string | undefined;
    pathFor(pageKey: string, id?: string): string;
}

export const workbenchPagesKey = createServiceKey<WorkbenchPagesService>('workbenchPages');

declare module '../../plugin.js' {
    interface PluginServices {
        workbenchPages: ServiceType<typeof workbenchPagesKey>;
    }
}
