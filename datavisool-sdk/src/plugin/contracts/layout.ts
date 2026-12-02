/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import { createServiceKey, type ServiceType, createEventKey } from '../../plugin.js';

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

/** One visit to a scene. The page aborts the signal when it leaves. */
export interface LayoutRequest {
    readonly projectId?: string;
    readonly signal: AbortSignal;
}

export interface LayoutCandidate<S extends LayoutSceneId> {
    readonly sceneId: S;
    readonly layoutId: string;
    readonly pluginId: string;
    readonly interfaceVersion: number;
    readonly priority: number;
    readonly isDefault?: boolean;
    readonly create: (request: LayoutRequest) => LayoutImplementation<S> | Promise<LayoutImplementation<S>>;
}

export type LayoutPreferences = Readonly<Partial<Record<LayoutSceneId,
    string | ((request: LayoutRequest) => string | undefined)>>>;

export type LayoutSelectionReason = 'configured' | 'priority' | 'default' | 'fallback-empty' | 'fallback-tie';

export interface LayoutCandidateSource {
    readonly layoutId: string;
    readonly pluginId: string;
}

export type LayoutDiagnostic = {readonly sceneId: string} & (
    | {readonly code: 'invalid-candidate' | 'invalid-fallback' | 'duplicate-layout' | 'reserved-layout' | 'priority-tie';
       readonly candidates: readonly LayoutCandidateSource[]}
    | {readonly code: 'preference-failed'; readonly cause: unknown}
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
    /** Select and create one layout for this visit. Aborting the request releases it. */
    openLayout<S extends LayoutSceneId>(sceneId: S, request: LayoutRequest): Promise<LayoutScenes[S]>;
    /** Read the currently announced or most recently opened live instance for this scene. */
    resolveLayout<S extends LayoutSceneId>(sceneId: S): LayoutScenes[S];
    getDiagnostics(): readonly LayoutDiagnostic[];
    /** Validate registrations, including each declared fallback, before UI mount. */
    prepareStartup(): Promise<void>;
}

export type OpenedLayout = {[S in LayoutSceneId]: {
    readonly sceneId: S;
    readonly layout: LayoutScenes[S];
    /** Withdraw instance-specific contributions before the layout is disposed. */
    onDispose(cleanup: () => void): void;
}}[LayoutSceneId];

export const layoutResolvedKey = createEventKey<OpenedLayout>('layout/resolved');

export const layoutKey = createServiceKey<LayoutService>('layout');

declare module '../../plugin.js' {
    interface PluginServices {
        layout: ServiceType<typeof layoutKey>;
    }
}
