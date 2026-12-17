/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintRuntimeKey} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {DesignerProjectSession, DesignerRuntimeMode, DesignerSessionFactory} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerProjectHostKey, projectLoadingKey, type ManagedProjectSession, type ProjectLoadBinding, type ProjectLoadingService, type ProjectLoadOperation} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

interface SessionEntry {
    readonly mode: DesignerRuntimeMode;
    readonly pendingLoads: Set<Promise<void>>;
    close(): void;
}

export function createProjectLoadingPlugin(): Plugin {
    return {
        id: 'project-loading',
        name: '项目加载',
        description: '提供编辑、预览和发布场景共用的项目加载流程。',
        logo: {type: 'icon', name: 'IconFolderOpen'},
        category: 'service',
        version: '0.1.0',
        requires: [designerProjectHostKey, backendRequestKey, blueprintRuntimeKey],
        provides: [projectLoadingKey],
        activate(context) {
            const designerProjectHost = context.get(designerProjectHostKey);
            const backendRequest = context.get(backendRequestKey);
            const blueprintRuntime = context.get(blueprintRuntimeKey);
            const loaders = new Map<DesignerRuntimeMode, ReturnType<ProjectLoadingService['registerProjectLoader']>>();
            const sessions = new Map<ManagedProjectSession, SessionEntry>();
            let accepting = true;
            const unavailable = () => Object.assign(new Error('项目加载插件已暂停或停用'), {name: 'AbortError'});
            const closeMode = (mode: DesignerRuntimeMode, activeLoads: Set<() => void>) => {
                const errors: unknown[] = [];
                for (const entry of [...sessions.values()].reverse()) {
                    if (mode !== entry.mode) continue;
                    try { entry.close(); } catch (error) { errors.push(error); }
                }
                // Embedded canvases can outlive their parent's session until React unmounts them.
                for (const cancel of activeLoads) {
                    try { cancel(); } catch (error) { errors.push(error); }
                }
                if (errors.length) throw new AggregateError(errors, '关闭项目加载会话失败');
            };
            const attachLoad = (session: ManagedProjectSession, binding: ProjectLoadBinding): DesignerProjectSession => {
                let operation: ProjectLoadOperation | undefined;
                let latestLoad: Promise<void> | undefined;
                const pendingLoads = new Set<Promise<void>>();
                const close = () => {
                    if (!sessions.delete(session)) return;
                    const errors: unknown[] = [];
                    try { operation?.cancel(); } catch (error) { errors.push(error); }
                    try { session.close(); } catch (error) { errors.push(error); }
                    if (errors.length) throw new AggregateError(errors, '关闭项目会话失败');
                };
                sessions.set(session, {mode: binding.mode, pendingLoads, close});
                return {
                    get loaded() { return session.loaded; },
                    get name() { return session.name; },
                    editing: session.editing,
                    getProjectId: () => session.getProjectId(),
                    getSnapshot: scope => session.getSnapshot(scope),
                    readRemoteComponentPaths: () => session.readRemoteComponentPaths(),
                    renderCanvas: actions => session.renderCanvas(actions),
                    load(id, password, onAccessExpired) {
                        if (!sessions.has(session)) throw new Error('Designer project session is closed.');
                        if (!accepting) throw unavailable();
                        operation ??= binding.createLoad(session.loadTarget);
                        session.beforeProjectLoad();
                        const pending = operation.load(id, {password, referenced: false, onAccessExpired}).then(() => {
                            if (latestLoad === pending && sessions.has(session) && session.loaded)
                                session.afterProjectLoad();
                        }).finally(() => {
                            pendingLoads.delete(pending);
                            if (latestLoad === pending) latestLoad = undefined;
                        });
                        latestLoad = pending;
                        pendingLoads.add(pending);
                        return pending;
                    },
                    close,
                };
            };
            context.provide(projectLoadingKey, {
                registerProjectLoader(strategy, host = designerProjectHost) {
                    if (!accepting) throw unavailable();
                    const {mode} = strategy;
                    if (loaders.has(mode)) throw new Error(`项目加载模式 ${mode} 已有插件注册`);
                    const activeLoads = new Set<() => void>();
                    const ensureRegistered = () => {
                        if (!accepting || loaders.get(mode) !== registration) throw unavailable();
                    };
                    let factory: Promise<DesignerSessionFactory> | undefined;
                    const prepareFactory = async (): Promise<DesignerSessionFactory> => {
                        const {bindProjectLoader} = await import('./loadProject.ts');
                        ensureRegistered();
                        const binding = bindProjectLoader(strategy, backendRequest, blueprintRuntime, ensureRegistered, activeLoads);
                        const create = await host.prepare(binding);
                        ensureRegistered();
                        return () => {
                            ensureRegistered();
                            return attachLoad(create(), binding);
                        };
                    };
                    const registration = {
                        async prepare() {
                            ensureRegistered();
                            factory ??= prepareFactory().catch(error => {
                                factory = undefined;
                                throw error;
                            });
                            return factory;
                        },
                        dispose() {
                            if (loaders.get(mode) !== registration) return;
                            loaders.delete(mode);
                            closeMode(mode, activeLoads);
                        },
                    };
                    loaders.set(mode, registration);
                    return registration;
                },
                async prepare(mode) {
                    if (!accepting) throw unavailable();
                    const loader = loaders.get(mode);
                    if (!loader) throw new Error(`未注册项目加载模式 ${mode} 的插件`);
                    return loader.prepare();
                },
            });
            const updateSessions = (operation: (session: ManagedProjectSession) => void) => {
                const errors: unknown[] = [];
                for (const session of sessions.keys()) {
                    try { operation(session); } catch (error) { errors.push(error); }
                }
                if (errors.length) throw new AggregateError(errors, '更新项目加载会话状态失败');
            };
            context.onStop({
                pause() {
                    accepting = false;
                    updateSessions(session => session.pauseForStop());
                },
                async prepare() {
                    await Promise.all([...sessions].flatMap(([session, {pendingLoads}]) =>
                        [session.prepareForStop(), Promise.allSettled(pendingLoads)]));
                },
                cancel() {
                    accepting = true;
                    updateSessions(session => session.cancelStop());
                },
            });
            context.onDispose(() => {
                accepting = false;
                const errors: unknown[] = [];
                for (const registration of [...loaders.values()].reverse()) {
                    try { registration.dispose(); } catch (error) { errors.push(error); }
                }
                if (errors.length) throw new AggregateError(errors, '清理项目加载框架失败');
            });
        },
    };
}
