/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, Suspense, useEffect, useState, useSyncExternalStore, type ComponentType} from 'react';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerSessionKey} from '@datavisool/sdk/plugin/contracts/designerSession';
import {editorCanvasKey, type EditorCanvasProps, type EditorCanvasSelectionMenuItem, type EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {editorCanvasRepairKey} from '@datavisool/sdk/plugin/contracts/editorCanvasRepair';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {designerWorkspaceChangedKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {editorLayoutKey, type EditorRegionProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {getContext} from '@/visloom/index.ts';
import {createCanvasShortcutInput} from './shortcutInput.ts';
import {createLazyCanvasRuntime} from './lazyCanvasRuntime.ts';
import type {EditorCanvasRuntime} from './editorCanvasRuntime.tsx';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {designerCatalogKey} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import {contextMenuKey} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {editorHistoryKey} from '@datavisool/sdk/plugin/contracts/editorHistory';
import {editorTemplatesKey} from '@datavisool/sdk/plugin/contracts/editorTemplates';
import {runGetCurrentCanvasSelectionTool} from './agentSelection.ts';
import {agentToolsKey} from '@datavisool/sdk/plugin/contracts/agent';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';

const emptySelection = Object.freeze({ids: Object.freeze([]), source: 'system' as const});

type CanvasRuntimeLoader = {
    ensure(): Promise<EditorCanvasRuntime>;
    subscribe(listener: () => void): () => void;
    getRevision(): number;
    isAbort(error: unknown): boolean;
};

/** Only the canvas owner facade is registered at application startup. */
export function createEditorCanvasPlugin(): Plugin {
    return {
        id: 'editor-canvas',
        name: '编辑画布',
        description: '在编辑器中呈现可选中和操作图层的设计画布。',
        logo: {type: 'icon', name: 'IconRectangle'},
        category: 'editor',
        version: '0.1.0',
        requires: [globalMessageKey, i18nKey, designerSessionKey, designerCatalogKey, editorLayoutKey, contextMenuKey, editorHistoryKey, editorProjectActionsKey],
        runtimeRequires: [agentToolsKey, editorTemplatesKey, editorToolbarKey],
        provides: [editorCanvasKey],
        activate(context) {
            context.onRuntimeService(agentToolsKey, tools => tools.register({
                name:'get_current_canvas_selection', executor:'frontend', permission:'read',
                description:'获取本回合已锁定的画布选区及组件实例信息',
                parameters:{type:'object',properties:{},additionalProperties:false},
                execute: (_,session) => runGetCurrentCanvasSelectionTool(session),
            }));
            context.onRuntimeService(agentToolsKey, tools => tools.register({
                name: 'inspect_canvas_changes', executor: 'frontend', permission: 'read',
                description: '列出本会话完整草稿的待应用变更、版本和画布冲突。不会应用或保存。',
                parameters: {type: 'object', properties: {}, additionalProperties: false},
                execute(_, session) {
                    const review = session.readReview();
                    if (!review) throw new Error('请先打开当前项目的画布审查');
                    return {revision: review.revision, changes: review.changes, conflicted: review.conflicted};
                },
            }));
            let pluginActive = true;
            const selectionMenuItems = observable.map<string, EditorCanvasSelectionMenuItem>(undefined, {deep: false});
            const readSelectionMenuItems = () => [...selectionMenuItems.values()];
            const shortcutInput = createCanvasShortcutInput();
            const runtimeLoader = createLazyCanvasRuntime(
                () => import('./editorCanvasRuntime.tsx'),
                module => module.createEditorCanvasRuntime(context, shortcutInput, readSelectionMenuItems),
            );
            const reportLoadError = (error: unknown) => {
                if (!runtimeLoader.isAbort(error)) console.error('加载画布能力失败', error);
            };
            const ensureRuntime = runtimeLoader.ensure;
            const currentService = () => runtimeLoader.current?.service;
            const captureScene = () => {
                const scene = context.get(designerSessionKey).readEditingScene();
                if (!scene?.identity || !scene.isActive()) return undefined;
                return {scene, identity: scene.identity, version: scene.version};
            };
            const isSceneRequestCurrent = (request: NonNullable<ReturnType<typeof captureScene>>) => {
                const current = context.get(designerSessionKey).readEditingScene();
                return current === request.scene && Boolean(current?.isActive()
                    && current.identity === request.identity && current.version === request.version);
            };
            const createSceneAbortError = () => new DOMException('画布场景在等待运行时初始化时已切换。', 'AbortError');
            const loadThen = <T,>(
                request: ReturnType<typeof captureScene>,
                action: (service: EditorCanvasRuntime['service']) => T | Promise<T>,
                signal?: AbortSignal,
            ): Promise<T> => {
                if (!request || signal?.aborted || !isSceneRequestCurrent(request))
                    return Promise.reject(createSceneAbortError());
                return ensureRuntime().then(runtime => {
                    if (signal?.aborted || !isSceneRequestCurrent(request)) throw createSceneAbortError();
                    return action(runtime.service);
                });
            };
            const scheduleOnCurrentScene = (action: (service: EditorCanvasRuntime['service']) => void) => {
                const request = captureScene();
                if (!request) return;
                void loadThen(request, action).catch(reportLoadError);
            };

            const canvas: EditorCanvasService = {
                readControls: () => currentService()?.readControls?.(),
                registerShortcutInput: shortcutInput.register,
                registerSelectionMenuItem(item) {
                    if (!pluginActive || runtimeLoader.isPaused) throw new Error('The canvas plugin is stopping.');
                    if (selectionMenuItems.has(item.id)) throw new Error(`Canvas selection menu item '${item.id}' is already registered.`);
                    runInAction(() => selectionMenuItems.set(item.id, item));
                    return () => runInAction(() => {
                        if (selectionMenuItems.get(item.id) === item) selectionMenuItems.delete(item.id);
                    });
                },
                prepareInspectorDomain(signal) {
                    return loadThen(captureScene(), service => service.prepareInspectorDomain(signal), signal);
                },
                prepareLayerDomain(signal) {
                    return loadThen(captureScene(), service => service.prepareLayerDomain(signal), signal);
                },
                isSceneActive(sceneVersion) { return currentService()?.isSceneActive(sceneVersion) ?? false; },
                readAiWorkspace() { return currentService()?.readAiWorkspace(); },
                prepareAiEditing(scope, signal) {
                    return loadThen(captureScene(), service => service.prepareAiEditing(scope, signal), signal);
                },
                recordChange(change) { return currentService()?.recordChange(change) ?? false; },
                performAction(action) {
                    const request = captureScene();
                    return request
                        ? loadThen(request, service => service.performAction(action)).catch(error => {
                            if (!runtimeLoader.isAbort(error)) reportLoadError(error);
                        })
                        : Promise.resolve();
                },
                paste(data) {
                    const request = captureScene();
                    return request
                        ? loadThen(request, service => service.paste(data)).catch(error => {
                            if (!runtimeLoader.isAbort(error)) reportLoadError(error);
                        })
                        : Promise.resolve();
                },
                readSelection() { return currentService()?.readSelection() ?? emptySelection; },
                readInputContext() {
                    return currentService()?.readInputContext() ?? {pointerTarget: null, contextMenuOpen: false};
                },
                closeContextMenu() { currentService()?.closeContextMenu(); },
                readSelectionTemplate() { return currentService()?.readSelectionTemplate(); },
                select(ids, source, interaction) {
                    const service = currentService();
                    if (service) service.select(ids, source, interaction);
                    else scheduleOnCurrentScene(next => next.select(ids, source, interaction));
                },
                getLayerType(id) { return currentService()?.getLayerType(id); },
                focus() {
                    const service = currentService();
                    if (service) service.focus();
                    else scheduleOnCurrentScene(next => next.focus());
                },
                resolveDrop(event) { return currentService()?.resolveDrop(event) ?? null; },
                insertLayer(layer, config) {
                    const service = currentService();
                    if (service) service.insertLayer(layer, config);
                    else scheduleOnCurrentScene(next => next.insertLayer(layer, config));
                },
                insertTemplate(template) {
                    const service = currentService();
                    if (service) service.insertTemplate(template);
                    else scheduleOnCurrentScene(next => next.insertTemplate(template));
                },
                insertTemplateAtomically(template, requiredSourceIds) {
                    return currentService()?.insertTemplateAtomically(template, requiredSourceIds);
                },
                renameLayer(id, name, sceneVersion) {
                    return currentService()?.renameLayer(id, name, sceneVersion) ?? false;
                },
                updateBaseTextContent(id, value, sceneVersion) {
                    return currentService()?.updateBaseTextContent(id, value, sceneVersion) ?? false;
                },
                undo() {
                    const service = currentService();
                    if (service) service.undo();
                    else scheduleOnCurrentScene(next => next.undo());
                },
                redo() {
                    const service = currentService();
                    if (service) service.redo();
                    else scheduleOnCurrentScene(next => next.redo());
                },
                prepareLayerEditing() { return loadThen(captureScene(), service => service.prepareLayerEditing()); },
                async prepareRepair() { return getContext().get(editorCanvasRepairKey).prepare(); },
            };
            context.provide(editorCanvasKey, canvas, {registerShortcutInput: 'cleanup', registerSelectionMenuItem: 'cleanup'});

            const editorLayout = context.get(editorLayoutKey);
            const CanvasRegion = observer((props: EditorRegionProps) => {
                const Draft = editorLayout.readView('canvasDraft');
                return <RuntimeCanvas loader={runtimeLoader} props={{...props, overlay: Draft && <Suspense><Draft/></Suspense>}}/>;
            });
            const unregisterCanvas = editorLayout.registerView('canvas', CanvasRegion, this.id);
            const unregisterWorkspaceListener = context.on(designerWorkspaceChangedKey, () => {
                if (!pluginActive) return;
                // Workspace entry is the first real use of canvas runtime; failure is local and retriable.
                if (context.get(designerSessionKey).readEditingScene()?.isActive())
                    void ensureRuntime().catch(reportLoadError);
            });
            context.onDispose(async () => {
                pluginActive = false;
                runInAction(() => selectionMenuItems.clear());
                const errors: unknown[] = [];
                try { unregisterWorkspaceListener(); } catch (error) { errors.push(error); }
                try { unregisterCanvas(); } catch (error) { errors.push(error); }
                try { await runtimeLoader.dispose(); } catch (error) { errors.push(error); }
                try { shortcutInput.dispose(); } catch (error) { errors.push(error); }
                if (errors.length) throw new AggregateError(errors, '释放画布插件失败。');
            });
            context.onStop({
                pause() {
                    shortcutInput.pause();
                    runtimeLoader.pause();
                },
                prepare() { return runtimeLoader.prepare(); },
                cancel() {
                    if (!pluginActive) return;
                    runtimeLoader.cancel();
                    shortcutInput.resume();
                },
                withdraw() {
                    shortcutInput.pause();
                    runtimeLoader.withdraw();
                },
            });
        },
    };
}

function RuntimeCanvas({
    loader,
    props,
}: {
    readonly loader: CanvasRuntimeLoader;
    readonly props: EditorCanvasProps;
}) {
    const tx = useDataVisoolUITranslate();
    const [attempt, setAttempt] = useState(0);
    const [Component, setComponent] = useState<ComponentType<EditorCanvasProps>>();
    const [error, setError] = useState<unknown>();
    const revision = useSyncExternalStore(
        loader.subscribe,
        loader.getRevision,
        () => 0,
    );

    useEffect(() => {
        let current = true;
        setError(undefined);
        void loader.ensure().then(runtime => {
            if (current) setComponent(() => runtime.contribution.Canvas);
        }).catch(loadError => {
            if (current && !loader.isAbort(loadError)) setError(loadError);
        });
        return () => { current = false; };
    }, [attempt, revision, loader]);

    if (Component) return createElement(Component, props);
    if (error) {
        return createElement('div', {role: 'alert', className: 'editor-canvas-load-error'},
            createElement('span', null, tx('画布加载失败。')),
            createElement('button', {type: 'button', onClick: () => {
                setComponent(undefined);
                setAttempt(value => value + 1);
            }}, tx('重试')),
        );
    }
    return createElement('div', {'aria-busy': true, 'aria-label': tx('正在加载画布能力')});
}
