/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {designerBlueprintChangedKey} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import {designerRuntimeKey, designerLayerModelChangedKey, designerWorkspaceChangedKey, type DesignerEditingWorkspace} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerSessionKey, type DesignerNavigationScene, type DesignerWorkspaceCanvas, type DesignerWorkspaceRuntime} from '@datavisool/sdk/plugin/contracts/designerSession';
import {designerModelKey} from '@datavisool/sdk/plugin/contracts/designerModel';
import {BaseApi} from '@/api/engineering/BaseApi.ts';
import {designerProjectHostKey, type ManagedProjectSession} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

export function createDesignerSessionPlugin(): Plugin {
    return {
        id: 'designer-session',
        name: '设计器会话',
        description: '创建和销毁设计器会话，隔离各会话的工作状态。',
        logo: {type: 'icon', name: 'IconCards'},
        category: 'service',
        version: '0.1.0',
        requires: [designerRuntimeKey, designerProjectHostKey, designerModelKey, backendRequestKey],
        provides: [designerSessionKey],
        activate(context) {
            const designerRuntime = context.get(designerRuntimeKey);
            const designerProjectHost = context.get(designerProjectHostKey);
            const designerModel = context.get(designerModelKey);
            const backendRequest = context.get(backendRequestKey);
            const baseApi = new BaseApi(backendRequest);
            const readSubproject = async (rootId: string, id: string, signal: AbortSignal) => {
                const children = await baseApi.getSubProjectList(rootId, {signal});
                return children.find(project => project.id === id);
            };
            const sessions = new Map<DesignerEditingWorkspace, ManagedProjectSession>();
            let active = true;
            let paused = false;
            let sceneVersion = 0;

            const unavailable = () => Object.assign(new Error('设计器编辑会话当前不可用。'), {name: 'AbortError'});
            const ensureAvailable = () => {
                if (!active || paused) throw unavailable();
            };
            const readWorkspace = (sceneVersion?: number) => {
                if (!active) return;
                for (const workspace of sessions.keys()) {
                    const scene = workspace.readScene();
                    if (scene?.isActive() && (sceneVersion === undefined || scene.version === sceneVersion)) return workspace;
                }
            };
            const reportEventError = (error: unknown) => console.error('发送设计器编辑事件失败', error);

            context.provide(designerSessionKey, {
                async prepareProject(binding) {
                    ensureAvailable();
                    const [{default: SceneNavigation}, {createEditingWorkspace}] = await Promise.all([
                        import('./sceneNavigation.ts'), import('./editingWorkspace.ts'),
                    ]);
                    ensureAvailable();
                    const create = await designerProjectHost.prepareEditing(binding, {
                        createModel: designerModel.createProject,
                        createNavigation: <Scene extends DesignerNavigationScene>() =>
                            new SceneNavigation<Scene>(() => ++sceneVersion),
                        createWorkspace: <Canvas extends DesignerWorkspaceCanvas>(host: DesignerWorkspaceRuntime<Canvas>) =>
                            createEditingWorkspace(host, binding, readSubproject, {
                                workspaceChanged: workspace => {
                                    void context.emit(designerWorkspaceChangedKey, workspace).catch(reportEventError);
                                },
                                blueprintChanged: event => {
                                    void context.emit(designerBlueprintChangedKey, event).catch(reportEventError);
                                },
                                layerChanged: event => {
                                    void context.emit(designerLayerModelChangedKey, event).catch(reportEventError);
                                },
                            }, () => active && !paused),
                        onClose: workspace => { sessions.delete(workspace); },
                    });
                    ensureAvailable();
                    return () => {
                        ensureAvailable();
                        const project = create();
                        if (!project.editing) {
                            project.close();
                            throw new Error('运行时未建立项目的编辑工作区。');
                        }
                        sessions.set(project.editing, project);
                        return project;
                    };
                },
                readEditingScene() {
                    return readWorkspace()?.readScene();
                },
                async prepareInspectorDomain(host, signal) {
                    ensureAvailable();
                    const workspace = readWorkspace();
                    if (!workspace) throw unavailable();
                    return designerRuntime.prepareInspectorDomain(workspace, {
                        ...host,
                        canWrite: () => active && !paused && sessions.has(workspace) && host.canWrite(),
                    }, signal);
                },
                async prepareAiDraftRenderer(scope, sceneVersion, signal, onDraftChanged) {
                    ensureAvailable();
                    const workspace = readWorkspace(sceneVersion);
                    if (!workspace) throw unavailable();
                    return designerRuntime.prepareAiDraftRenderer(workspace, scope, sceneVersion, signal, onDraftChanged);
                },
            });
            context.onStop({
                pause() { paused = true; },
                cancel() { paused = false; },
            });
            context.onDispose(() => {
                active = false;
                const errors: unknown[] = [];
                for (const session of [...sessions.values()].reverse()) {
                    try { session.close(); } catch (error) { errors.push(error); }
                }
                sessions.clear();
                if (errors.length) throw new AggregateError(errors, '清理设计器编辑会话失败。');
            });
        },
    };
}
