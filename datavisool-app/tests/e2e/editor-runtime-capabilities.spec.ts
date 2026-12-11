/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';
import {DesignerMode} from '@datavisool/sdk/types';

const projectData = {canvasManager: {width: 840, height: 480, adaptationType: 'none'}};
const projectViewTimeout = 20_000;

test.setTimeout(60_000);

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'runtime-capabilities-fixture', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            const id = pathname.split('/').at(-1);
            data = {id, name: `项目 ${id}`, dataJson: JSON.stringify(projectData)};
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
});

test('单独停用预览加载插件会关闭它的会话，编辑和发布仍可加载', async ({page}) => {
    await page.route('**/src/index.tsx', route => route.abort());
    await page.route('**/api/release/getReleaseData', route => route.fulfill({json: {
        code: 200, msg: '', data: {name: 'Published', dataJson: JSON.stringify({projectJson: JSON.stringify(projectData)})},
    }}));
    await page.goto('/login');
    const result = await page.evaluate(async previewMode => {
        const {createAppPlugins} = await import(/* @vite-ignore */ '/src/bootstrap/appPlugins.ts');
        const {createAppRuntime, mountAppRuntime} = await import(/* @vite-ignore */ '/src/bootstrap/createAppRuntime.ts');
        const app = await createAppRuntime(createAppPlugins().filter(({id}: {id: string}) => id !== 'project-preview'));
        await mountAppRuntime(app, document.getElementById('root')!);
        const projectLoading = app.get('projectLoading');
        const originalEnvironment = window.DATAVISOOL_ENV;
        const preview = await app.get('previewProjectLoader').prepare();
        const session = preview();
        await session.load('preview-before-stop');
        const wasLoaded = session.loaded;
        const edit = (await app.get('editProjectLoader').prepare())();
        await edit.load('editor');
        await app.stopPlugin('preview-project-loader');
        let staleFactoryRejected = false;
        try { preview(); } catch { staleFactoryRejected = true; }
        const missingModeRejected = await projectLoading.prepare(previewMode).then(
            () => false,
            (error: unknown) => error instanceof Error && error.message === `未注册项目加载模式 ${previewMode} 的插件`,
        );
        const editorId = edit.getProjectId();
        edit.close();
        const restored = window.DATAVISOOL_ENV === originalEnvironment;
        const release = (await app.get('releaseProjectLoader').prepare())();
        await release.load('released');
        const releaseId = release.getProjectId();
        release.close();
        await app.stop();
        return {wasLoaded, closed: !session.loaded, staleFactoryRejected, missingModeRejected, editorId, restored, releaseId};
    }, DesignerMode.PREVIEW);
    expect(result).toEqual({
        wasLoaded: true, closed: true, staleFactoryRejected: true, missingModeRejected: true,
        editorId: 'editor', restored: true, releaseId: 'released',
    });
});

test('运行时和蓝图节点 capability 在应用停用后拒绝迟到调用', async ({page}) => {
    await page.goto('/designer?id=runtime-capabilities');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});

    const result = await page.evaluate(async editMode => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const application = await startApplication();
        const runtime = application.get('designerRuntime');
        const projectLoading = application.get('projectLoading');
        const registry = await runtime.prepareBlueprintNodes();
        const definition = registry.get('BPGlobalNode');
        if (!definition) throw new Error('BPGlobalNode definition was not registered.');

        const controller = definition.createController({
            id: 'node-1', type: 'BPGlobalNode', name: 'before', input: [], output: [],
        } as any);
        let notifications = 0;
        const unsubscribe = controller.subscribe(() => { notifications += 1; });
        controller.update({name: 'after'});
        unsubscribe();
        const controllerState = {
            layoutType: definition.type,
            infoType: controller.getNodeInfo('node-1')?.type,
            updatedName: controller.getConfig()?.name,
            notifications,
        };
        controller.destroy();
        const controllerDestroyed = controller.getConfig() === null;

        const persistedTypes = registry.list().map(item => item.type).sort();
        const factory = await projectLoading.prepare(editMode);
        await application.stop();

        const errorName = (error: unknown) => error instanceof Error ? error.name : String(error);
        const outcome = async (operation: () => unknown | Promise<unknown>) => {
            try {
                const value = await operation() as {close?: () => void; destroy?: () => void} | undefined;
                value?.close?.();
                value?.destroy?.();
                return {status: 'resolved'};
            } catch (error) {
                return {status: 'rejected', name: errorName(error)};
            }
        };

        const afterStop = await Promise.all([
            outcome(() => runtime.prepareBlueprintNodes()),
            outcome(() => projectLoading.prepare(editMode)),
            outcome(() => factory()),
            outcome(() => definition.createController()),
        ]);
        return {persistedTypes, controllerState, controllerDestroyed, afterStop};
    }, DesignerMode.EDIT);

    expect(result.persistedTypes).toEqual([
        'BPGlobalNode',
        'BPGlobalVariableNode',
        'BPLayerNode',
        'BPConditionNode',
        'BPLogicalProcessNode',
        'BPMqttNode',
        'BPPopupBoxNode',
        'BPTimerNode',
        'BPVisibleNode',
        'BPWebSocketNode',
    ].sort());
    expect(result.controllerState).toEqual({
        layoutType: 'BPGlobalNode',
        infoType: 'BPGlobal',
        updatedName: 'after',
        notifications: 1,
    });
    expect(result.controllerDestroyed).toBe(true);
    expect(result.afterStop).toEqual(Array.from({length: 4}, () => ({status: 'rejected', name: 'AbortError'})));
});

test('蓝图运行时独立启动并按各自场景的连线执行旧版蓝图', async ({page}) => {
    await page.route('**/src/index.tsx', route => route.abort());
    await page.goto('/login');
    const result = await page.evaluate(async mode => {
        const {createAppPlugins} = await import(/* @vite-ignore */ '/src/bootstrap/appPlugins.ts');
        const {createAppRuntime} = await import(/* @vite-ignore */ '/src/bootstrap/createAppRuntime.ts');
        const app = await createAppRuntime(createAppPlugins().filter(({id}: {id: string}) => id === 'blueprint-runtime'));
        const runtime = app.get('blueprintRuntime');
        const nodes = await runtime.prepareNodes();
        const operations: unknown[] = [];
        const createScene = (name: string) => runtime.createScene({
            isActive: () => true,
            isEffectActive: () => true,
            createNodeScene: () => ({readLayers: () => ({}), setLayerVisible() {}, mountLayer: () => () => {}}),
            beginComponentLoads() {},
            areComponentsReady: () => true,
            emitComponentLoads() {},
            startVariableEffects() {},
            runLayerAction: (id: string, action: string, value: unknown, index?: number) =>
                operations.push([name, id, action, value, index]),
            writeVariable: (id: string, value: unknown) => operations.push([name, id, value]),
        });
        const graph = {
            pageId: 'page',
            bpNodeLayoutMap: {
                layer: {id: 'layer', type: 'BPLayerNode'},
                variable: {id: 'variable', type: 'BPGlobalVariableNode'},
            },
            bpAPMap: {'source:click:1': ['layer:show:0', 'variable:set:0']},
        };
        const first = createScene('first');
        const second = createScene('second');
        first.load(graph, mode);
        second.load([graph], mode);
        first.executor.triggerComponentEvent('source', 'click', 'item', 0);
        first.dispose();
        first.executor.triggerComponentEvent('source', 'click', 'late');
        second.executor.triggerComponentEvent('source', 'click', 'next');
        const pageIds = second.getData().map(({pageId}: {pageId: string}) => pageId);
        await app.stop();
        second.executor.triggerComponentEvent('source', 'click', 'after-stop');
        return {operations, pageIds, registryCleared: nodes.list().length === 0};
    }, DesignerMode.PREVIEW);
    expect(result).toEqual({
        operations: [
            ['first', 'layer', 'show', 'item', 0], ['first', 'variable', 'item'],
            ['second', 'layer', 'show', 'next', undefined], ['second', 'variable', 'next'],
        ],
        pageIds: ['page'],
        registryCleared: true,
    });
});
