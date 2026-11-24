/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {
    layoutResolvedKey, type LayoutCandidate, type LayoutCandidateSource, type LayoutDiagnostic,
    type LayoutImplementation, type LayoutPreferences, type LayoutSceneId, type LayoutScenes,
    type LayoutSelectionReason,
} from '@datavisool/sdk/plugin/contracts/layout';

interface LayoutSceneDeclaration {
    readonly interfaceVersion: number;
    readonly fallback: LayoutCandidateSource;
}

interface LayoutDispatcherOptions {
    readonly scenes: Readonly<Partial<Record<LayoutSceneId, LayoutSceneDeclaration>>>;
    readonly layouts?: LayoutPreferences;
}

type Candidate = LayoutCandidate<LayoutSceneId>;
type Implementation = LayoutImplementation<LayoutSceneId>;
type ReportDiagnostic = (diagnostic: LayoutDiagnostic) => void;

function source({layoutId, pluginId}: Candidate): LayoutCandidateSource {
    return {layoutId, pluginId};
}

function candidateSources(candidates: readonly Candidate[]): LayoutCandidateSource[] {
    return candidates.map(source).sort((a, b) => a.layoutId.localeCompare(b.layoutId) || a.pluginId.localeCompare(b.pluginId));
}

function validId(id: string): boolean {
    return typeof id === 'string' && Boolean(id) && id === id.trim() && !/\s/.test(id);
}

function validateCandidates(
    sceneId: LayoutSceneId,
    scene: LayoutSceneDeclaration,
    candidates: readonly Candidate[],
    fallbacks: readonly Candidate[],
    report: ReportDiagnostic,
) {
    const valid = (candidate: Candidate) => validId(candidate.layoutId) && validId(candidate.pluginId)
        && candidate.interfaceVersion === scene.interfaceVersion && Number.isFinite(candidate.priority)
        && (candidate.isDefault === undefined || typeof candidate.isDefault === 'boolean') && typeof candidate.create === 'function';
    const matchingFallbacks = fallbacks.filter(candidate => {
        if (valid(candidate) && candidate.layoutId === scene.fallback.layoutId && candidate.pluginId === scene.fallback.pluginId) return true;
        report({code: 'invalid-fallback', sceneId, candidates: [source(candidate)]});
        return false;
    });
    if (matchingFallbacks.length !== 1) {
        throw new Error(`Scene '${sceneId}' requires exactly one built-in layout '${scene.fallback.layoutId}' from '${scene.fallback.pluginId}'.`);
    }

    const groups = new Map<string, Candidate[]>();
    for (const candidate of candidates) {
        if (!valid(candidate)) {
            report({code: 'invalid-candidate', sceneId, candidates: [source(candidate)]});
        }
        if (!validId(candidate.layoutId)) continue;
        if (candidate.layoutId === scene.fallback.layoutId) {
            report({code: 'reserved-layout', sceneId, candidates: [source(candidate), scene.fallback]});
        } else {
            const group = groups.get(candidate.layoutId) ?? [];
            group.push(candidate);
            groups.set(candidate.layoutId, group);
        }
    }

    const available = new Map<string, Candidate>();
    for (const id of [...groups.keys()].sort()) {
        const group = groups.get(id)!;
        if (group.length > 1) report({code: 'duplicate-layout', sceneId, candidates: candidateSources(group)});
        else if (valid(group[0])) available.set(id, group[0]);
    }
    return {fallback: matchingFallbacks[0], available};
}

async function selectLayout(
    sceneId: LayoutSceneId,
    fallback: Candidate,
    remaining: Map<string, Candidate>,
    preference: string | undefined,
    report: ReportDiagnostic,
) {
    let fallbackAttempted = false;
    let fallbackFailure: unknown;
    const tryCandidate = async (candidate: Candidate, reason: LayoutSelectionReason) => {
        remaining.delete(candidate.layoutId);
        if (candidate === fallback) fallbackAttempted = true;
        let implementation: Implementation | undefined;
        try {
            implementation = await candidate.create();
            if (implementation?.api?.layoutId !== candidate.layoutId) {
                throw new Error(`Layout factory must return the API for '${candidate.layoutId}'.`);
            }
        } catch (error) {
            let cause = error;
            try {
                await implementation?.dispose?.();
            } catch (cleanupError) {
                cause = new AggregateError([cause, cleanupError], 'Layout initialization and cleanup failed.');
            }
            if (candidate === fallback) fallbackFailure = cause;
            report({code: 'initialization-failed', sceneId, candidate: source(candidate), cause});
            return;
        }
        report({code: 'selected', sceneId, candidate: source(candidate), reason});
        return {candidate, implementation};
    };

    if (preference !== undefined) {
        const configured = preference === fallback.layoutId ? fallback : remaining.get(preference);
        if (configured) {
            const selected = await tryCandidate(configured, 'configured');
            if (selected) return selected;
        } else {
            report({code: 'unavailable-config', sceneId, layoutId: preference});
        }
    }

    let fallbackReason: LayoutSelectionReason = 'fallback-empty';
    while (remaining.size) {
        const candidates = [...remaining.values()];
        const highestPriority = candidates.reduce((priority, candidate) => Math.max(priority, candidate.priority), -Infinity);
        const highest = candidates.filter(candidate => candidate.priority === highestPriority);
        const defaults = highest.filter(candidate => candidate.isDefault);
        const winner = highest.length === 1 ? highest[0] : defaults.length === 1 ? defaults[0] : undefined;
        if (!winner) {
            report({code: 'priority-tie', sceneId, candidates: candidateSources(highest)});
            fallbackReason = 'fallback-tie';
            break;
        }
        const selected = await tryCandidate(winner, highest.length === 1 ? 'priority' : 'default');
        if (selected) return selected;
    }

    if (!fallbackAttempted) {
        const selected = await tryCandidate(fallback, fallbackReason);
        if (selected) return selected;
    }
    throw new Error(`The built-in layout '${fallback.layoutId}' for scene '${sceneId}' failed to initialize.`, {cause: fallbackFailure});
}

/**
 * 按场景选择布局并公布选型结果。应用在挂载前等待业务插件注册区域，再校验区域占用。
 * @pluginDocs
 */
export function createLayoutDispatcherPlugin({scenes, layouts = {}}: LayoutDispatcherOptions): Plugin {
    return {
        id: 'layout-dispatcher',
        version: '0.1.0',
        requires: [],
        provides: ['layout'],
        activate(context) {
            const sceneEntries = Object.entries(scenes) as [LayoutSceneId, LayoutSceneDeclaration][];
            const declarations = new Map(sceneEntries);
            const preferences = {...layouts};
            const candidates = new Set<Candidate>();
            const fallbacks = new Set<Candidate>();
            const diagnostics: LayoutDiagnostic[] = [];
            const selected = new Map<LayoutSceneId, {candidate: Candidate; implementation: Implementation}>();
            let active = true;
            let preparation: Promise<void> | undefined;

            const report: ReportDiagnostic = diagnostic => {
                diagnostics.push(diagnostic);
                if (diagnostic.code !== 'selected') console.warn('Layout preparation:', diagnostic);
            };
            const register = (registry: Set<Candidate>, descriptor: Candidate) => {
                if (!active || preparation) throw new Error('Register layouts during plugin activation.');
                const candidate = {...descriptor};
                registry.add(candidate);
                return {dispose() { registry.delete(candidate); }};
            };

            const prepare = async () => {
                if (!active) throw new Error('Layout dispatcher is not active.');
                for (const registry of [candidates, fallbacks]) {
                    for (const candidate of registry) {
                        if (!declarations.has(candidate.sceneId)) {
                            report({
                                sceneId: candidate.sceneId, code: registry === candidates ? 'invalid-candidate' : 'invalid-fallback',
                                candidates: [source(candidate)],
                            });
                        }
                    }
                }

                for (const [sceneId, scene] of sceneEntries) {
                    const {fallback, available} = validateCandidates(
                        sceneId, scene, [...candidates].filter(candidate => candidate.sceneId === sceneId),
                        [...fallbacks].filter(candidate => candidate.sceneId === sceneId), report,
                    );
                    const selection = await selectLayout(sceneId, fallback, available, preferences[sceneId], report);
                    if (!active) {
                        await selection.implementation.dispose?.();
                        throw new Error('Layout dispatcher was stopped during preparation.');
                    }
                    selected.set(sceneId, selection);
                }

                for (const [sceneId, {candidate, implementation}] of selected) {
                    await context.emit(layoutResolvedKey, {sceneId});
                    if (!active) throw new Error('Layout dispatcher was stopped during preparation.');
                    for (const issue of implementation.validateRegions?.() ?? []) {
                        report({code: 'region', sceneId, candidate: source(candidate), issue});
                    }
                }
            };

            context.onDispose(async () => {
                active = false;
                candidates.clear();
                fallbacks.clear();
                const implementations = [...selected.values()].reverse();
                selected.clear();
                const errors: unknown[] = [];
                for (const {implementation} of implementations) {
                    try {
                        await implementation.dispose?.();
                    } catch (error) {
                        errors.push(error);
                    }
                }
                if (errors.length) throw new AggregateError(errors, 'Failed to dispose selected layouts.');
            });

            context.provide('layout', {
                registerLayout: candidate => register(candidates, candidate),
                registerFallback: candidate => register(fallbacks, candidate),
                resolveLayout<S extends LayoutSceneId>(sceneId: S): LayoutScenes[S] {
                    const selection = selected.get(sceneId);
                    if (!selection) throw new Error(`Layout for scene '${sceneId}' has not been resolved.`);
                    // Registration binds each candidate's API type to its scene ID.
                    return selection.implementation.api as LayoutScenes[S];
                },
                getDiagnostics: () => [...diagnostics],
                prepareStartup() {
                    preparation ??= Promise.resolve().then(prepare);
                    return preparation;
                },
            });
        },
    };
}
