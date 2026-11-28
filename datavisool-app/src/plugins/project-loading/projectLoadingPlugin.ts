/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import type {DesignerRuntimeMode, DesignerSessionFactory} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {ManagedProjectSession, ProjectLoadingService} from '@datavisool/sdk/plugin/contracts/projectLoading';

export function createProjectLoadingPlugin(): Plugin {
    return {
        id: 'project-loading',
        version: '0.1.0',
        requires: ['designerProjectHost', 'backendRequest'],
        provides: ['projectLoading'],
        activate(context) {
            const {designerProjectHost, backendRequest} = context;
            const loaders = new Map<DesignerRuntimeMode, ReturnType<ProjectLoadingService['registerProjectLoader']>>();
            const sessions = new Map<ManagedProjectSession, DesignerRuntimeMode>();
            let accepting = true;
            const unavailable = () => Object.assign(new Error('项目加载插件已暂停或停用'), {name: 'AbortError'});
            const closeMode = (mode: DesignerRuntimeMode, activeLoads: Set<() => void>) => {
                const errors: unknown[] = [];
                for (const [session, owner] of [...sessions].reverse()) {
                    if (mode !== owner) continue;
                    sessions.delete(session);
                    try { session.close(); } catch (error) { errors.push(error); }
                }
                // Embedded canvases can outlive their parent's session until React unmounts them.
                for (const cancel of activeLoads) {
                    try { cancel(); } catch (error) { errors.push(error); }
                }
                if (errors.length) throw new AggregateError(errors, '关闭项目加载会话失败');
            };
            context.provide('projectLoading', {
                registerProjectLoader(strategy) {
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
                        const binding = bindProjectLoader(strategy, backendRequest, ensureRegistered, activeLoads);
                        const create = await designerProjectHost.prepare(binding);
                        ensureRegistered();
                        return () => {
                            ensureRegistered();
                            const session = create();
                            sessions.set(session, mode);
                            return {
                                ...session,
                                get loaded() { return session.loaded; },
                                get name() { return session.name; },
                                close() {
                                    sessions.delete(session);
                                    session.close();
                                },
                            };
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
                    await Promise.all(Array.from(sessions.keys(), session => session.prepareForStop()));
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
