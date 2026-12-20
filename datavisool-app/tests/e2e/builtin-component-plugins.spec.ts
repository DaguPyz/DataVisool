/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

const legacyDefaults = JSON.parse(readFileSync(new URL('./fixtures/builtin-legacy-defaults.json', import.meta.url), 'utf8'));

// Keep the persisted component keys explicit. Plugin directory names are a separate identifier.
const builtins = [
    ['3d-model', 'ThreeModel', 'ThreeModelComponent.tsx'],
    ['base-button', 'BaseButton', 'View.tsx'],
    ['base-color-block', 'BaseColorBlock', 'View.tsx'],
    ['base-iframe', 'BaseIframe', 'BaseIframeComponent.tsx'],
    ['base-image', 'BaseImage', 'BaseImageComponent.tsx'],
    ['base-input', 'BaseInput', 'BaseInputComponent.tsx'],
    ['base-select', 'BaseSelect', 'BaseSelectComponent.tsx'],
    ['base-switch', 'Switch', 'BaseSwitchComponent.tsx'],
    ['base-tab', 'BaseTab', 'BaseTabComponent.tsx'],
    ['base-table', 'LcBaseTable', 'BaseTableComponent.tsx'],
    ['base-text', 'BaseText', 'BaseTextComponent.tsx'],
    ['base-video', 'BaseVideo', 'BaseVideoComponent.tsx'],
    ['carousel', 'carousel', 'CarouselComponent.tsx'],
    ['date-time', 'DateTime', 'DateTimeComponent.tsx'],
    ['date-time-picker', 'DateTimePicker', 'DateTimePickerComponent.tsx'],
    ['digital-flipper', 'DigitalFlipper', 'DigitalFlipperComponent.tsx'],
    ['flv-player', 'FlvPlayer', 'FlvPlayerComponent.tsx'],
    ['four-angle-glow-border', 'FourAngleGlowBorder', 'FourAngleGlowBorder.tsx'],
    ['hls-player', 'HlsPlayer', 'HlsPlayerComponent.tsx'],
    ['text-scroller', 'TextScroller', 'TextScrollerComponent.tsx'],
] as const;
const projectId = 'builtin-fixture';
const instanceId = (type: string) => `fixture-${type}`;
const viewPaths = builtins.map(([plugin, , view]) => `/src/plugins/components/${plugin}/${view}`);
const releaseUrl = `/release/${Buffer.from(projectId).toString('base64')}`;

async function expectAllMounted(page: Page) {
    await expect.poll(() => page.evaluate(entries => {
        const manager = window.DATAVISOOL_ENV?.currentManager;
        return entries.filter(type => {
            const id = `fixture-${type}`;
            const layer = document.getElementById(id);
            const controller = manager?.layerManager.controllers[id];
            return layer?.dataset.type === type && controller && typeof controller.registerEvent === 'function'
                && Object.getPrototypeOf(controller) === Object.prototype && controller.getConfig()?.base?.type === type;
        });
    }, builtins.map(([, type]) => type)), {timeout: 30_000}).toEqual(builtins.map(([, type]) => type));
    await expect(page.getByText('组件渲染异常', {exact: true})).toHaveCount(0);
}

async function expectStylePanelsStayMounted(page: Page) {
    const stylePanel = page.locator('#datavisool-config-panel[data-config-menu="style"] .datavisool-gui').first();
    for (const [, type] of builtins) {
        await test.step(`${type} 的样式表单保持挂载`, async () => {
            const id = instanceId(type);
            await page.evaluate(async layerId => {
                const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
                const app = await startApplication();
                app.get('editorCanvas').select([layerId], 'canvas', {kind: 'inspect', id: layerId});
            }, id);
            await expect(page.locator('#datavisool-config-panel .component-info-id')).toContainText(id);
            await expect(stylePanel).toBeVisible();
            const node = await stylePanel.elementHandle();
            try {
                const changes = await page.evaluate(async layerId => {
                    const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
                    const editor = (await startApplication()).get('editorCanvas');
                    const controller = (await editor.prepareInspectorDomain()).createControllerFacade(layerId)!;
                    const checkpoint = () => controller.getConfig()?.__stylePanelTest ?? null;
                    const afterFrame = () => new Promise<void>(resolve =>
                        requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
                    controller.update({__stylePanelTest: true});
                    const edited = checkpoint();
                    editor.undo();
                    await afterFrame();
                    const undone = checkpoint();
                    editor.redo();
                    await afterFrame();
                    const redone = checkpoint();
                    editor.undo();
                    await afterFrame();
                    return {edited, undone, redone, final: checkpoint()};
                }, id);
                expect(changes).toEqual({edited: true, undone: null, redone: true, final: null});
                expect(await node!.evaluate(element => element.isConnected)).toBe(true);
            } finally {
                await node?.dispose();
            }
        });
    }
}

test('内置组件独立启用，旧类型可编辑保存、预览和发布，停用后保留配置', async ({page}) => {
    test.setTimeout(100_000);
    const snapshotDate = legacyDefaults.DateTimePicker.data.value;
    await page.clock.setFixedTime(new Date(`${snapshotDate}T12:00:00Z`));
    const requested = new Set<string>();
    let stored = '';
    let published = '';
    page.on('request', request => requested.add(new URL(request.url()).pathname));
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'builtin-fixture', username: 'tester', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route('**/fixture-assets/frame.html', route => route.fulfill({contentType: 'text/html', body: '历史 iframe'}));
    await page.route('**/fixture-assets/image.svg', route => route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#244466"/></svg>',
    }));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            data = {id: projectId, name: '历史内置组件项目', dataJson: stored};
        } else if (pathname === '/api/project/update') {
            stored = route.request().postDataJSON().dataJson;
            data = true;
        } else if (pathname.startsWith('/api/release/getReleaseInfo/')) {
            data = {encrypt: false};
        } else if (pathname === '/api/release/getReleaseData') {
            data = {name: '历史组件发布', dataJson: JSON.stringify({projectJson: published})};
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });

    await page.goto('/home/console');
    const registered = await page.evaluate(async entries => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const catalog = await app.get('designerCatalog').prepare();
        return entries.map(([plugin, type]) => ({
            version: app.getPluginVersion(plugin),
            keys: catalog.listComponents().filter(item => item.key === type).map(item => item.key),
            docType: catalog.getComponent(type)?.aiDocumentation?.componentType,
            config: catalog.createInitialConfig(type),
        }));
    }, builtins);
    for (const [index, [, type]] of builtins.entries()) {
        expect(registered[index], type).toMatchObject({version: '0.1.0', keys: [type], docType: type});
        const original = legacyDefaults[type];
        const expected = type === 'ThreeModel'
            ? {...original, base: {...original.base, name: '3D 模型查看器'}}
            : original;
        expect(JSON.parse(JSON.stringify(registered[index].config)), type).toEqual(expected);
    }
    expect(viewPaths.filter(path => requested.has(path))).toEqual([]);

    const ids = builtins.map(([, type]) => instanceId(type));
    const button = instanceId('BaseButton');
    const colorBlock = instanceId('BaseColorBlock');
    const loadedAnchor = `${button}:loaded:1`;
    const hideAnchor = `${colorBlock}:hide:0`;
    const historicBlueprint = {
        pageId: 'fixture-blueprint',
        pageName: '旧加载事件',
        bpNodeLayoutMap: {
            [button]: {id: button, type: 'BPLayerNode', position: {x: 0, y: 0}},
            [colorBlock]: {id: colorBlock, type: 'BPLayerNode', position: {x: 220, y: 0}},
        },
        bpNodeConfigMap: {
            [button]: {id: button, type: 'BPLayerNode', name: '旧按钮', enabled: true},
            [colorBlock]: {id: colorBlock, type: 'BPLayerNode', name: '旧色块', enabled: true},
        },
        bpAPMap: {[loadedAnchor]: [hideAnchor]},
        bpAPLineMap: {},
        bpLines: {},
    };
    const project = {
        bluePrintManager: [historicBlueprint],
        canvasManager: {width: 1120, height: 880, adaptationType: 'none'},
        layerManager: {
            layerHeader: ids[0],
            layerTail: ids.at(-1),
            layerConfigs: Object.fromEntries(builtins.map(([, type], index) => [ids[index], {
                id: ids[index], name: type, type,
                prev: ids[index - 1], next: ids[index + 1],
                x: index % 4 * 270, y: Math.floor(index / 4) * 160, width: 250, height: 140, order: builtins.length - index,
            }])),
            elemConfigs: Object.fromEntries(builtins.map(([, type], index) => {
                const config = legacyDefaults[type];
                let style = config.style;
                if (type === 'ThreeModel') style = {...style, source: {...style.source, url: ''}, scene: {}};
                if (type === 'HlsPlayer') style = {...style, url: ''};
                if (type === 'BaseIframe') style = {...style, src: '/fixture-assets/frame.html'};
                if (type === 'BaseImage') style = {...style, onLineUrl: '/fixture-assets/image.svg'};
                const data = type === 'BaseText'
                    ? {...config.data, staticData: {value: '旧基础文本'}, value: '旧基础文本'}
                    : config.data;
                return [ids[index], {
                    ...config, base: {...config.base, id: ids[index], name: type, type}, style, data,
                    fixtureExtension: {values: [0, false, '旧字段']},
                }];
            })),
        },
    };
    stored = JSON.stringify(project);
    published = stored;

    await page.goto(`/designer?id=${projectId}`);
    await expectAllMounted(page);
    expect(viewPaths.filter(path => !requested.has(path))).toEqual([]);
    await expectStylePanelsStayMounted(page);
    const text = page.locator(`#${instanceId('BaseText')} .base-text-component`);
    await expect(text).toHaveText('旧基础文本');
    await text.dblclick();
    await text.getByRole('textbox').fill('保存后的基础文本');
    await text.getByRole('textbox').blur();
    await expect(text).toHaveText('保存后的基础文本');
    const saving = page.waitForResponse('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    expect((await (await saving).json()).data).toBe(true);
    const savedProject = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(stored));
    expect(savedProject.bluePrintManager).toMatchObject([historicBlueprint]);
    const saved = savedProject.layerManager;
    for (const [, type] of builtins) {
        const id = instanceId(type);
        const expectedLayer = project.layerManager.layerConfigs[id];
        expect(saved.layerConfigs[id], id).toEqual(JSON.parse(JSON.stringify({
            ...expectedLayer, name: type === 'BaseText' ? '保存后的基础文本' : expectedLayer.name,
        })));
        const expected = project.layerManager.elemConfigs[id];
        if (type === 'BaseText') {
            expect(saved.elemConfigs[id], id).toEqual(JSON.parse(JSON.stringify({
                ...expected,
                data: {...expected.data, staticData: {value: '保存后的基础文本'}, value: '保存后的基础文本'},
            })));
        } else {
            expect(saved.elemConfigs[id], id).toEqual(JSON.parse(JSON.stringify(expected)));
        }
    }
    await page.reload();
    await expectAllMounted(page);
    await expect(text).toHaveText('保存后的基础文本');

    for (const url of [`/preview?id=${projectId}`, releaseUrl]) {
        await page.goto(url);
        await expectAllMounted(page);
        await expect(page.locator(`#${colorBlock} [data-layer-transform]`)).toHaveCSS('visibility', 'hidden');
        await expect(text).toHaveText(url === releaseUrl ? '旧基础文本' : '保存后的基础文本');
        await expect(page.frameLocator(`#${instanceId('BaseIframe')} iframe`).getByText('历史 iframe')).toBeVisible();
    }

    const stopped = await page.evaluate(async entries => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const catalog = await app.get('designerCatalog').prepare();
        const manager = window.DATAVISOOL_ENV.currentManager;
        for (const [plugin] of entries) await app.stopPlugin(plugin);
        return entries.map(([, type]) => {
            const id = `fixture-${type}`;
            return {
                catalog: catalog.getComponent(type)?.key,
                mounted: Boolean(manager.layerManager.controllers[id]),
                config: manager.layerManager.readComponentConfig(id)?.fixtureExtension,
            };
        });
    }, builtins);
    for (const [index, [, type]] of builtins.entries()) {
        expect(stopped[index], type).toEqual({mounted: false, config: {values: [0, false, '旧字段']}});
    }
});
