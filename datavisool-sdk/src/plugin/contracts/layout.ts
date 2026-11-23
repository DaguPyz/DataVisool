/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createEventKey} from '../../plugin.js';

/** Extend this map from each scene's public contract. */
export interface LayoutScenes {}
export type LayoutSceneId = keyof LayoutScenes & string;

export interface Registration {
    dispose(): void;
}

export interface LayoutRegionIssue {
    readonly code: 'unknown-region' | 'invalid-contribution' | 'region-conflict';
    readonly region: string;
    readonly contributionIds: readonly string[];
}

export interface LayoutImplementation<S extends LayoutSceneId> {
    readonly api: LayoutScenes[S] & {readonly layoutId: string};
    validateRegions?(): readonly LayoutRegionIssue[];
    dispose?(): void | Promise<void>;
}

export interface LayoutCandidate<S extends LayoutSceneId> {
    readonly sceneId: S;
    readonly layoutId: string;
    readonly pluginId: string;
    readonly interfaceVersion: number;
    readonly priority: number;
    readonly isDefault?: boolean;
    readonly create: () => LayoutImplementation<S> | Promise<LayoutImplementation<S>>;
}

export type LayoutPreferences = Readonly<Partial<Record<LayoutSceneId, string>>>;

export type LayoutSelectionReason = 'configured' | 'priority' | 'default' | 'fallback-empty' | 'fallback-tie';

export interface LayoutCandidateSource {
    readonly layoutId: string;
    readonly pluginId: string;
}

export type LayoutDiagnostic = {readonly sceneId: string} & (
    | {readonly code: 'invalid-candidate' | 'invalid-fallback' | 'duplicate-layout' | 'reserved-layout' | 'priority-tie';
       readonly candidates: readonly LayoutCandidateSource[]}
    | {readonly code: 'unavailable-config'; readonly layoutId: string}
    | {readonly code: 'initialization-failed'; readonly candidate: LayoutCandidateSource; readonly cause: unknown}
    | {readonly code: 'selected'; readonly candidate: LayoutCandidateSource; readonly reason: LayoutSelectionReason}
    | {readonly code: 'region'; readonly candidate: LayoutCandidateSource; readonly issue: LayoutRegionIssue}
);

export interface LayoutService {
    /** Register a candidate during activation. Candidate diagnostics are produced during preparation. */
    registerLayout<S extends LayoutSceneId>(candidate: LayoutCandidate<S>): Registration;
    /** Register the built-in implementation declared by the host for this scene. */
    registerFallback<S extends LayoutSceneId>(candidate: LayoutCandidate<S>): Registration;
    resolveLayout<S extends LayoutSceneId>(sceneId: S): LayoutScenes[S];
    getDiagnostics(): readonly LayoutDiagnostic[];
    /** Select the layouts, await region contributions, and validate them before UI mount. */
    prepareStartup(): Promise<void>;
}

export const layoutResolvedKey = createEventKey<{readonly sceneId: LayoutSceneId}>('layout/resolved');

declare module '../../plugin.js' {
    interface PluginServices {
        layout: LayoutService;
    }
}
