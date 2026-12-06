/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {layoutKey, layoutResolvedKey, type LayoutCandidate, type LayoutCandidateSource, type LayoutDiagnostic, type LayoutImplementation, type LayoutPreferences, type LayoutRequest, type LayoutSceneId, type LayoutScenes, type LayoutSelectionReason, type OpenedLayout} from '@datavisool/sdk/plugin/contracts/layout';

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
    request: LayoutRequest,
    isRegistered: (candidate: Candidate) => boolean,
    report: ReportDiagnostic,
) {
    let fallbackAttempted = false;
    let fallbackFailure: unknown;
    const tryCandidate = async (candidate: Candidate, reason: LayoutSelectionReason) => {
        request.signal.throwIfAborted();
        remaining.delete(candidate.layoutId);
        if (!isRegistered(candidate)) return;
        if (candidate === fallback) fallbackAttempted = true;
        let implementation: Implementation | undefined;
        try {
            implementation = await candidate.create(request);
            request.signal.throwIfAborted();
            if (!isRegistered(candidate)) throw new Error(`Layout '${candidate.layoutId}' was withdrawn.`);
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
            request.signal.throwIfAborted();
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
        const candidates = [...remaining.values()].filter(isRegistered);
        if (!candidates.length) break;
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

interface LiveLayout {
    readonly implementation: Implementation;
    dispose(): Promise<void>;
}

interface Scene {
    readonly declaration: LayoutSceneDeclaration;
    readonly candidates: Set<Candidate>;
    readonly fallbacks: Set<Candidate>;
    readonly instances: Set<LiveLayout>;
    validated?: ReturnType<typeof validateCandidates>;
    validationIssues: LayoutDiagnostic[];
    visitIssues: LayoutDiagnostic[];
    notification?: Promise<void>;
}

/**
 * 启动时按场景登记布局。页面进入时选出本次使用的实现，离开时释放该实例。
 * @pluginDocs
 */
export function createLayoutDispatcherPlugin({scenes, layouts = {}}: LayoutDispatcherOptions): Plugin {
    return {
        id: 'layout-dispatcher',
        name: '布局调度',
        description: '在工作台、编辑器和蓝图等场景为应用选择已注册的布局。',
        logo: {type: 'icon', name: 'IconSwap'},
        category: 'system',
        version: '0.1.0',
        requires: [],
        provides: [layoutKey],
        activate(context) {
            const groups = new Map<LayoutSceneId, Scene>();
            for (const [id, declaration] of Object.entries(scenes)) {
                groups.set(id as LayoutSceneId, {declaration, candidates: new Set(), fallbacks: new Set(),
                    instances: new Set(), validationIssues: [], visitIssues: []});
            }
            const preferences = {...layouts};
            const unknownScenes: LayoutDiagnostic[] = [];
            const pending = new Set<Promise<unknown>>();
            const visits = new Set<() => void>();
            let active = true;
            let preparation: Promise<void> | undefined;

            function track<T>(task: Promise<T>) {
                pending.add(task);
                const done = () => { pending.delete(task); };
                task.then(done, done);
                return task;
            }

            const report = (issues: LayoutDiagnostic[], diagnostic: LayoutDiagnostic) => {
                issues.push(diagnostic);
                if (diagnostic.code !== 'selected') console.warn('Layout selection:', diagnostic);
            };
            const candidatesFor = (sceneId: LayoutSceneId, scene: Scene) => {
                if (!scene.validated) {
                    scene.validationIssues = [];
                    scene.validated = validateCandidates(sceneId, scene.declaration, [...scene.candidates], [...scene.fallbacks],
                        issue => report(scene.validationIssues, issue));
                }
                return scene.validated;
            };
            const register = (kind: 'candidates' | 'fallbacks', descriptor: Candidate) => {
                if (!active || preparation) throw new Error('Register layouts during plugin activation.');
                const scene = groups.get(descriptor.sceneId);
                if (!scene) {
                    report(unknownScenes, {sceneId: descriptor.sceneId, code: kind === 'fallbacks' ? 'invalid-fallback' : 'invalid-candidate',
                        candidates: [source(descriptor)]});
                    return {dispose() {}};
                }
                const candidate = {...descriptor};
                scene[kind].add(candidate);
                scene.validated = undefined;
                return {dispose() { if (scene[kind].delete(candidate)) scene.validated = undefined; }};
            };

            async function createLayoutForPage<S extends LayoutSceneId>(sceneId: S, request: LayoutRequest): Promise<LayoutScenes[S]> {
                const scene = groups.get(sceneId);
                if (!scene) throw new Error(`Unknown layout scene '${sceneId}'.`);
                const {fallback, available} = candidatesFor(sceneId, scene);
                const issues: LayoutDiagnostic[] = [];
                scene.visitIssues = issues;
                const configured = preferences[sceneId];
                let preference: string | undefined;
                try {
                    preference = typeof configured === 'function' ? configured(request) : configured;
                } catch (cause) {
                    report(issues, {code: 'preference-failed', sceneId, cause});
                }
                const registered = (candidate: Candidate) => scene.candidates.has(candidate) || scene.fallbacks.has(candidate);
                const {candidate, implementation} = await selectLayout(sceneId, fallback, new Map(available), preference,
                    request, registered, issue => report(issues, issue));

                const cleanups: Array<() => void> = [];
                let disposed = false;
                const close = () => {
                    void track(instance.dispose()).catch(error => console.error('Failed to release layout.', error));
                };
                const instance: LiveLayout = {
                    implementation,
                    async dispose() {
                        if (disposed) return;
                        disposed = true;
                        request.signal.removeEventListener('abort', close);
                        scene.instances.delete(instance);
                        const errors: unknown[] = [];
                        for (const cleanup of cleanups.reverse()) {
                            try { cleanup(); } catch (error) { errors.push(error); }
                        }
                        try { await implementation.dispose?.(); } catch (error) { errors.push(error); }
                        if (errors.length) throw new AggregateError(errors, 'Failed to release layout.');
                    },
                };
                const api = implementation.api as LayoutScenes[S];
                const notify = async () => {
                    request.signal.throwIfAborted();
                    scene.instances.add(instance);
                    await context.emit(layoutResolvedKey, {
                        sceneId, layout: api, onDispose(cleanup: () => void) {
                            if (disposed) cleanup();
                            else cleanups.push(cleanup);
                        },
                    } as OpenedLayout);
                    request.signal.throwIfAborted();
                    for (const issue of implementation.validateRegions?.() ?? []) {
                        report(issues, {code: 'region', sceneId, candidate: source(candidate), issue});
                    }
                };
                // Existing subscribers can synchronously read the announced instance with resolveLayout().
                // Serialize only notification for this scene, so factories and other scenes stay independent.
                const notification = (scene.notification ?? Promise.resolve()).then(notify);
                scene.notification = notification.catch(() => {});
                try {
                    await notification;
                    request.signal.throwIfAborted();
                    request.signal.addEventListener('abort', close, {once: true});
                    return api;
                } catch (error) {
                    try { await instance.dispose(); } catch (cleanupError) {
                        throw new AggregateError([error, cleanupError], 'Layout setup and cleanup failed.');
                    }
                    throw error;
                }
            }

            context.onDispose(async () => {
                active = false;
                const releases = [...groups.values()].flatMap(scene => [...scene.instances].reverse().map(instance => instance.dispose()));
                for (const leave of visits) leave();
                const results = await Promise.allSettled(releases);
                await Promise.allSettled([...pending]);
                groups.clear();
                const errors = results.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
                if (errors.length) throw new AggregateError(errors, 'Failed to dispose layouts.');
            });

            context.provide(layoutKey, {
                registerLayout: candidate => register('candidates', candidate),
                registerFallback: candidate => register('fallbacks', candidate),
                async openLayout(sceneId, {projectId, signal}) {
                    if (!active) throw new Error('Layout dispatcher is not active.');
                    signal.throwIfAborted();
                    const controller = new AbortController();
                    const leave = () => {
                        visits.delete(leave);
                        signal.removeEventListener('abort', leave);
                        controller.abort(signal.reason);
                    };
                    visits.add(leave);
                    signal.addEventListener('abort', leave, {once: true});
                    try {
                        return await track(createLayoutForPage(sceneId, {projectId, signal: controller.signal}));
                    } catch (error) {
                        leave();
                        throw error;
                    }
                },
                resolveLayout<S extends LayoutSceneId>(sceneId: S): LayoutScenes[S] {
                    const current = [...(groups.get(sceneId)?.instances ?? [])].at(-1);
                    if (!current) throw new Error(`Layout for scene '${sceneId}' has not been resolved.`);
                    return current.implementation.api as LayoutScenes[S];
                },
                getDiagnostics: () => [...unknownScenes, ...[...groups.values()].flatMap(scene =>
                    [...scene.validationIssues, ...scene.visitIssues])],
                prepareStartup() {
                    preparation ??= Promise.resolve().then(() => {
                        if (!active) throw new Error('Layout dispatcher is not active.');
                        for (const [sceneId, scene] of groups) {
                            if (scene.candidates.size || scene.fallbacks.size) candidatesFor(sceneId, scene);
                        }
                    });
                    return preparation;
                },
            }, {registerLayout: 'registration', registerFallback: 'registration'});
        },
    };
}
