/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';
import type {PluginContextApi} from '../../plugin.js';
import {layoutResolvedKey, type LayoutRegionIssue, type Registration} from './layout.js';
import type {NavigationProps} from './navigation.js';
import type {RouteLocation} from './router.js';

export const workbenchLayoutInterfaceVersion = 1;

export interface WorkbenchRouteViewProps {
    readonly outlet: ReactNode;
    readonly location: RouteLocation;
}

export interface WorkbenchRegionProps {
    logo: {readonly compact: boolean};
    navigation: NavigationProps;
    account: {readonly compact: boolean};
    content: WorkbenchRouteViewProps;
}

export interface WorkbenchRegionContribution<K extends keyof WorkbenchRegionProps> {
    readonly id: string;
    readonly View: ComponentType<WorkbenchRegionProps[K]>;
    /** Whether the navigation view can render in compact mode. */
    readonly supportsCompact?: K extends 'navigation' ? boolean : never;
}

export interface RegionRegistration extends Registration {
    /** Whether the contribution could occupy the region when it was registered. */
    readonly accepted: boolean;
}

export interface WorkbenchLayoutApi {
    readonly layoutId: string;
    readonly View: ComponentType<WorkbenchRouteViewProps>;
    registerRegion<K extends keyof WorkbenchRegionProps>(
        region: K,
        contribution: WorkbenchRegionContribution<NoInferRegion<K>>,
    ): RegionRegistration;
}

// Keep the region argument as the source of inference under TypeScript 5.0.
type NoInferRegion<K> = [K][K extends unknown ? 0 : never];

declare module './layout.js' {
    interface LayoutScenes {
        workbench: WorkbenchLayoutApi;
    }
}

type WorkbenchRegions = {readonly [K in keyof WorkbenchRegionProps]?: WorkbenchRegionContribution<K>};

/** Attach the contribution to each opened workbench until the page or contributing plugin leaves. */
export function registerWorkbenchRegion<K extends keyof WorkbenchRegionProps>(context: PluginContextApi, region: K,
    contribution: WorkbenchRegionContribution<NoInferRegion<K>>) {
    const registrations = new Set<RegionRegistration>();
    context.onDispose(context.on(layoutResolvedKey, opened => {
        if (opened.sceneId !== 'workbench') return;
        const registration = opened.layout.registerRegion(region, contribution);
        registrations.add(registration);
        opened.onDispose(() => {
            if (registrations.delete(registration)) registration.dispose();
        });
    }));
    context.onDispose(() => {
        for (const registration of registrations) registration.dispose();
        registrations.clear();
    });
}

/** Create a single-value registry owned by one workbench layout instance. */
export function createWorkbenchRegionRegistry() {
    const groups = {logo: new Set(), navigation: new Set(), account: new Set(), content: new Set()} as {
        [K in keyof WorkbenchRegionProps]: Set<WorkbenchRegionContribution<K>>;
    };
    const listeners = new Set<() => void>();
    const rejected = new Set<LayoutRegionIssue>();
    let snapshot: WorkbenchRegions = {};

    const update = <K extends keyof WorkbenchRegionProps>(region: K) => {
        const group = groups[region];
        const value = group.size === 1 ? group.values().next().value : undefined;
        if (value === snapshot[region]) return;
        snapshot = {...snapshot, [region]: value};
        for (const listener of listeners) listener();
    };

    const registerRegion: WorkbenchLayoutApi['registerRegion'] = (region, contribution) => {
        const known = Object.prototype.hasOwnProperty.call(groups, region);
        if (!known || typeof contribution?.id !== 'string' || !contribution.id.trim() || !contribution.View) {
            const issue: LayoutRegionIssue = {
                code: known ? 'invalid-contribution' : 'unknown-region',
                region: String(region),
                contributionIds: typeof contribution?.id === 'string' ? [contribution.id] : [],
            };
            rejected.add(issue);
            return {accepted: false, dispose() { rejected.delete(issue); }};
        }

        const group = groups[region];
        const entry = {...contribution};
        group.add(entry);
        update(region);
        return {
            accepted: group.size === 1,
            dispose() {
                if (group.delete(entry)) update(region);
            },
        };
    };

    return {
        registerRegion,
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
        getSnapshot: (): WorkbenchRegions => snapshot,
        validateRegions(): readonly LayoutRegionIssue[] {
            const issues = [...rejected];
            for (const [region, group] of Object.entries(groups)) {
                if (group.size > 1) {
                    issues.push({code: 'region-conflict', region, contributionIds: [...group].map(entry => entry.id).sort()});
                }
            }
            return issues;
        },
    };
}
