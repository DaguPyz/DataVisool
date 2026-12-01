/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {afterEach, describe, expect, it, vi} from 'vitest';
import type {Plugin} from '@datavisool/sdk/plugin';
import {DesignerMode} from '@datavisool/sdk/types';

vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {}
        removeEventListener() {}
        postMessage() {}
        terminate() {}
    }, configurable: true});
});

import {createProjectLoadingPlugin} from '@/plugins/project-loading/projectLoadingPlugin.ts';
import {createEditProjectLoaderPlugin} from '@/plugins/edit-project-loader/editProjectLoaderPlugin.ts';
import DesignerProjectView from '@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView.ts';
import {createDataSourcePlugin} from '@/plugins/data-source/dataSourcePlugin.tsx';
import {createDesignerRuntimePlugin} from '@/plugins/designer-runtime/designerRuntimePlugin.ts';
import {createDesignerSessionPlugin} from '@/plugins/designer-session/designerSessionPlugin.ts';
import {createDesignerModelPlugin} from '@/plugins/designer-model/designerModelPlugin.ts';
import {createBlueprintRuntimePlugin} from '@/plugins/blueprint-runtime/blueprintRuntimePlugin.ts';
import {createI18nPlugin} from '@/plugins/i18n/i18nPlugin.ts';
import {PluginLifecycleError, Visloom} from '@/visloom/index.ts';
import {fixtureGlobalMessage} from './support/globalMessageFixture.tsx';

vi.mock('@/plugins/project-loading/builtinProjectComponents.ts', () => ({builtinProjectComponents: []}));

describe('designer runtime stop rollback', () => {
    const originalEnvironmentDescriptor = Object.getOwnPropertyDescriptor(window, 'DATAVISOOL_ENV');

    afterEach(() => {
        vi.restoreAllMocks();
        if (originalEnvironmentDescriptor)
            Object.defineProperty(window, 'DATAVISOOL_ENV', originalEnvironmentDescriptor);
        else
            Reflect.deleteProperty(window, 'DATAVISOOL_ENV');
    });

    it('keeps the loaded editing scene when a later plugin withdraw rejects stop', async () => {
        const install = vi.spyOn(DesignerProjectView.prototype, 'installProject');

        let failWithdraw = true;
        const withdrawFailure = new Error('later plugin withdraw failed');
        const blocker: Plugin = {
            id: 'late-withdraw-blocker',
            version: '0.1.0',
            requires: [],
            provides: ['backendRequest', 'globalMessage'],
            activate(context) {
                context.provide('backendRequest', {get: async (path: string) => path.startsWith('/api/project/getProjectData/')
                    ? {id: path.split('/').at(-1), name: 'preserved project', dataJson: JSON.stringify({
                        layerManager: {
                            layerHeader: 'group',
                            layerTail: 'group',
                            layerConfigs: {group: {id: 'group', type: 'group', x: 10, y: 20}},
                            elemConfigs: {group: {base: {id: 'group'}, style: {opacity: 1}}},
                        },
                    })}
                    : []} as never);
                context.provide('globalMessage', fixtureGlobalMessage);
                context.onStop({
                    withdraw() {
                        if (failWithdraw) {
                            failWithdraw = false;
                            throw withdrawFailure;
                        }
                    },
                });
            },
        };

        const runtime = new Visloom();
        let started = false;
        try {
            // Reverse stop order prepares the runtime before the later blocker fails.
            await runtime.start([blocker, createI18nPlugin(), createBlueprintRuntimePlugin(), createDataSourcePlugin(), createDesignerRuntimePlugin(),
                createProjectLoadingPlugin(), createDesignerModelPlugin(), createDesignerSessionPlugin(), createEditProjectLoaderPlugin()]);
            started = true;
            const service = runtime.get('designerSession');
            const createSession = await runtime.get('editProjectLoader').prepare();
            const session = createSession();
            await session.load('project-before-stop');
            expect(install).toHaveBeenCalledOnce();
            expect(session.getSnapshot()?.id).toBe('project-before-stop');
            const scene = service.readEditingScene();
            expect(scene?.isActive()).toBe(true);
            expect(scene?.updateCanvasConfig({width: 1680})).toBe(true);
            const layers = scene!.layers.read()!;
            expect(layers.layers.group?.x).toBe(10);
            const move = scene!.layers.patch(layers, [{id: 'group', layer: {x: 36}}])!;
            expect(move).toBeDefined();
            expect(session.getSnapshot()?.data.layerManager?.layerConfigs?.group.x).toBe(36);
            expect(scene!.applyChanges(move.steps, 'before')).toBe(true);
            expect(session.getSnapshot()?.data.layerManager?.layerConfigs?.group.x).toBe(10);
            expect(scene!.applyChanges(move.steps, 'after')).toBe(true);
            expect(session.getSnapshot()?.data.layerManager?.layerConfigs?.group.x).toBe(36);
            expect(scene!.variables.save({key: 'sample', value: 17})).toBe('saved');
            const variable = scene!.variables.list().find(item => item.key === 'sample')!;
            expect(scene!.variables.read(variable.id)?.value).toBe(17);
            window.DATAVISOOL_ENV.currentManager.globalVariableManager.globalVariableInstance[variable.id].setValue(21);
            expect(session.getSnapshot()?.data.globalVariableManager?.globalVariables[variable.id].value).toBe(17);
            const config = scene!.layers.read()!;
            expect(scene!.layers.patch(config, [{id: 'group', config: {style: {opacity: 0.5}}}])).toBeDefined();
            const liveController = {getConfig: () => ({style: {opacity: 0}}), destroy() {}};
            window.DATAVISOOL_ENV.currentManager.layerManager.controllers.group = liveController;
            expect(session.getSnapshot()?.data.layerManager?.elemConfigs?.group.style.opacity).toBe(0.5);
            const graph = scene!.blueprints.read()!;
            expect(graph.pages).toHaveLength(1);
            expect(scene!.blueprints.write([{...graph.pages[0], pageName: '已编辑蓝图'}], graph)).toBeDefined();
            const savedGraph = session.getSnapshot()?.data.bluePrintManager;
            expect(savedGraph).toEqual([expect.objectContaining({pageName: '已编辑蓝图'})]);
            expect(session.renderCanvas().width).toBe(1680);
            expect(session.getSnapshot()?.data.canvasManager?.width).toBe(1680);

            const stop = runtime.stop();
            await expect(stop).rejects.toBeInstanceOf(PluginLifecycleError);
            // The lifecycle wrapper preserves the failing hook's original error as `cause`.
            await expect(stop).rejects.toMatchObject({
                pluginId: 'late-withdraw-blocker',
                phase: 'withdraw',
                cause: withdrawFailure,
            });

            expect(runtime.get('designerSession')).toBe(service);
            expect(session.getSnapshot()?.id).toBe('project-before-stop');
            expect(session.getSnapshot()?.data.canvasManager?.width).toBe(1680);
            const rootScene = service.readEditingScene();
            expect(rootScene?.isActive()).toBe(true);

            expect(await session.editing?.open('subproject')).toBe(true);
            expect(rootScene?.isActive()).toBe(false);
            expect(session.editing?.read()).toMatchObject({rootId: 'project-before-stop', activeId: 'subproject', nested: false});
            session.editing?.rename('subproject', '已重命名子项目');
            expect(session.getSnapshot()).toMatchObject({id: 'subproject', name: '已重命名子项目'});
            expect(session.getSnapshot('root')?.data.layerManager?.layerConfigs?.group.x).toBe(36);
            expect(await session.editing?.open('project-before-stop')).toBe(true);
            expect(session.getSnapshot()).toMatchObject({id: 'project-before-stop', data: {canvasManager: {width: 1680}}});

            await runtime.stop();
            started = false;
        } finally {
            if (started) {
                try { await runtime.stop(); } catch { /* Preserve the assertion failure. */ }
            }
        }
    });

    it('loads and renders a preview with both editing plugins absent', async () => {
        const services: Plugin = {
            id: 'preview-test-services',
            version: '0.1.0',
            requires: [],
            provides: ['backendRequest', 'globalMessage'],
            activate(context) {
                context.provide('backendRequest', {get: async () => []} as never);
                context.provide('globalMessage', fixtureGlobalMessage);
            },
        };
        const app = new Visloom();
        await app.start([
            services, createI18nPlugin(), createBlueprintRuntimePlugin(), createDataSourcePlugin(),
            createDesignerRuntimePlugin(), createProjectLoadingPlugin(),
        ]);
        try {
            const loader = app.get('projectLoading').registerProjectLoader({
                mode: DesignerMode.PREVIEW,
                componentData: 'saved',
                open: id => ({
                    readProject: () => ({id, data: {canvasManager: {width: 960, height: 540}}}),
                    dataAccess: {getCommonApi: async () => null, executeDatabase: async () => undefined},
                }),
            });
            const create = await loader.prepare();
            const preview = create();
            await preview.load('preview-project');
            expect(preview.editing).toBeUndefined();
            expect(preview.renderCanvas()).toMatchObject({width: 960, height: 540});
            preview.close();
        } finally {
            await app.stop();
        }
    });
});
