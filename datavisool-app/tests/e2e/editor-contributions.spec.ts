/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import type {LayoutDiagnostic} from '@datavisool/sdk/plugin/contracts/layout';

const projectData = {canvasManager: {width: 840, height: 480, adaptationType: 'none'}};
const projectViewTimeout = 20_000;

test.setTimeout(60_000);

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'contributions-fixture', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname === '/api/assets/session') data = true;
        else if (pathname.startsWith('/api/release/target/')) data = {contentRevision: 0};
        else if (pathname.startsWith('/api/project/getProjectData/')) {
            const id = pathname.split('/').at(-1);
            data = {id, name: `项目 ${id}`, dataJson: JSON.stringify(projectData)};
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
});

async function selectedLayouts(page: Page) {
    return page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const diagnostics: readonly LayoutDiagnostic[] = (await startApplication()).get('layout').getDiagnostics();
        return diagnostics.filter(item => item.code === 'selected');
    });
}

async function stopPlugin(page: Page, id: string) {
    await page.evaluate(async pluginId => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        await (await startApplication()).stopPlugin(pluginId);
    }, id);
}

test('工具栏可在主编辑器缺席时登记，选定布局后沿用同一份登记', async ({page}) => {
    await page.route('**/src/index.tsx', route => route.abort());
    await page.goto('/');
    const result = await page.evaluate(async () => {
        const {createAppPlugins} = await import(/* @vite-ignore */ '/src/bootstrap/appPlugins.ts');
        const {createAppRuntime} = await import(/* @vite-ignore */ '/src/bootstrap/createAppRuntime.ts');
        const ids = new Set(['layout-dispatcher', 'home-layout', 'editor-layout', 'editor-floating-layout', 'editor-toolbar']);
        const runtime = await createAppRuntime(createAppPlugins().filter(({id}: {id: string}) => ids.has(id)));
        try {
            const regions = runtime.get('editorLayout');
            const layouts = runtime.get('layout');
            const before = regions.readView('toolbar');
            await layouts.prepareStartup();
            const selected = (await layouts.openLayout('editor', {signal: new AbortController().signal})).layoutId;
            const sameView = regions.readView('toolbar') === before;
            await runtime.stopPlugin('editor-toolbar');
            return {registered: Boolean(before), selected, sameView, withdrawn: regions.readView('toolbar') === undefined};
        } finally {
            await runtime.stop();
        }
    });
    expect(result).toEqual({registered: true, selected: 'editor.floating', sameView: true, withdrawn: true});
});

test('主编辑器默认使用内置悬浮布局，窄屏工具栏与面板各自可用', async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.goto('/designer?id=floating-layout');
    const floating = page.locator('.designer-workspace-shell');
    await expect(floating.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    expect(await selectedLayouts(page)).toContainEqual(expect.objectContaining({
        sceneId: 'editor', candidate: {layoutId: 'editor.floating', pluginId: 'editor-floating-layout'}, reason: 'fallback-empty',
    }));
    await floating.getByRole('button', {name: '图层', exact: true}).click();
    const panel = floating.locator('.designer-left-panel');
    await expect(panel).toBeVisible();
    const toolbar = (await floating.locator('.workspace-toolbar-container').boundingBox())!;
    const dock = (await panel.boundingBox())!;
    expect(dock.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
    const fit = floating.getByRole('button', {name: '适配画板'});
    await expect(fit).toBeVisible();
    await page.setViewportSize({width: 1440, height: 900});
    await fit.click();
    const wideDock = (await panel.boundingBox())!;
    await expect.poll(async () => (await floating.locator('#designer-ds-content').boundingBox())!.x)
        .toBeGreaterThan(wideDock.x + wideDock.width);
});

test('顶部工具栏显示所有功能按钮，返回首页取决于当前项目保存结果', async ({page}) => {
    let saveSucceeds = false;
    await page.route('**/api/project/update', route => route.fulfill({
        json: {code: 200, msg: '', data: saveSucceeds},
    }));
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/designer?id=toolbar-buttons');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});

    const toolbar = page.locator('.workspace-toolbar-container');
    const button = (name: string) => toolbar.getByRole('button', {name, exact: true});
    const names = [
        '返回首页', '选择工具', '抓手工具', '打开组件库', '添加基础文本', '添加基础色块', '新建循环容器',
        '打开蓝图编辑器', '画布设置', '主题设置', '全局滤镜', '撤销', '重做', '快捷键帮助',
    ];
    await expect(toolbar.getByRole('button')).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
        await expect(toolbar.getByRole('button').nth(index)).toHaveAccessibleName(name);
    }

    await button('抓手工具').click();
    await expect(button('抓手工具')).toHaveAttribute('aria-pressed', 'true');
    await button('选择工具').click();
    await expect(button('选择工具')).toHaveAttribute('aria-pressed', 'true');

    const status = page.locator('.workspace-footer-status');
    await button('添加基础文本').click();
    await expect(status).toContainText('图层 1');
    await button('添加基础色块').click();
    await expect(status).toContainText('图层 2');
    await button('新建循环容器').click();
    await expect(status).toContainText('图层 3');
    await button('撤销').click();
    await expect(status).toContainText('图层 2');
    await button('重做').click();
    await expect(status).toContainText('图层 3');

    const saveResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/project/update');
    await button('返回首页').click();
    expect((await (await saveResponse).json()).data).toBe(false);
    await expect(canvas).toBeVisible();
    saveSucceeds = true;
    await button('返回首页').click();
    await expect(page).toHaveURL(/\/home(?:\/|$)/);
});

test('两个布局按各自的规则选出唯一工具栏，停用胜出插件后自动换用下一位', async ({page}) => {
    await page.route(url => url.pathname === '/src/index.tsx', async route => {
        const url = new URL('/tests/e2e/fixtures/editor-layout-host.tsx', route.request().url());
        await route.fulfill({response: await route.fetch({url: url.href})});
    });
    await page.setViewportSize({width: 1640, height: 580});
    await page.goto('/designer?id=layout-selection&layout=editor.columns');
    const columns = page.getByTestId('editor-columns');
    const artboard = columns.locator('#designer-ds-content');
    await expect(artboard).toBeVisible({timeout: projectViewTimeout});
    await expect(columns.locator('header .workspace-footer-status')).toBeVisible();
    await expect(columns.locator('.workspace-project-identity')).toHaveCount(0);
    const compact = page.getByRole('toolbar', {name: '精简工具栏', exact: true});
    const standard = page.getByRole('toolbar', {name: '画布工具', exact: true});
    await expect(standard).toBeVisible();
    await expect(compact).toHaveCount(0);
    const selections = await selectedLayouts(page);
    expect(selections).toContainEqual(expect.objectContaining({
        sceneId: 'editor', candidate: {layoutId: 'editor.columns', pluginId: 'fixture-editor-columns'}, reason: 'configured',
    }));
    expect(selections.map(selection => selection.sceneId)).toEqual(['editor']);
    expect(await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const runtime = await startApplication();
        const regions = runtime.get('editorLayout');
        return regions.readView('toolbar') === regions.readView('toolbar', runtime.get('layout').resolveLayout('editor'));
    })).toBe(true);
    await columns.getByRole('button', {name: '适配画板'}).click();
    const viewport = (await columns.locator('.designer-ds-container').boundingBox())!;
    // In this wide column the artboard is limited by height, with the canvas's 48px padding at each edge.
    await expect.poll(async () => (await artboard.boundingBox())!.height).toBeCloseTo(viewport.height - 96, 0);
    await stopPlugin(page, 'editor-toolbar');
    await expect(standard).toHaveCount(0);
    await compact.getByRole('button', {name: '添加基础文本', exact: true}).click();
    await expect(artboard.locator('.base-text-component')).toHaveCount(1);
    await compact.getByRole('button', {name: '全局滤镜', exact: true}).click();
    const filter = page.locator('.datavisool-global-filter-dialog');
    await expect(filter).toBeVisible();
    await filter.getByRole('button', {name: '完成', exact: true}).click();
    await expect(filter).toHaveCount(0);
    const dock = columns.getByRole('complementary', {name: 'Dock column'});
    await dock.getByRole('button', {name: '图层', exact: true}).click();
    await expect(dock.locator('.designer-left-panel')).toBeVisible();
    const dockBounds = (await dock.locator('.designer-left').boundingBox())!;
    const canvasBounds = (await columns.getByRole('main').boundingBox())!;
    expect(dockBounds.x).toBeGreaterThanOrEqual(canvasBounds.x + canvasBounds.width - 1);
    await expect(columns.getByRole('group', {name: '编辑辅助操作'})).toBeVisible();
    await expect(columns.getByRole('group', {name: '画布缩放'})).toHaveCSS('position', 'static');
    await dock.getByRole('button', {name: /基础文本/}).click();
    const inspector = columns.getByRole('complementary', {name: 'Inspector column'});
    await expect(inspector.getByRole('region', {name: '组件属性'})).toBeVisible();
    await expect(inspector.locator('.designer-right')).toHaveCSS('position', 'static');

    await page.goto('/designer?id=layout-selection&layout=editor.floating');
    await expect(page.locator('.designer-workspace-shell #designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    expect(await selectedLayouts(page)).toContainEqual(expect.objectContaining({
        sceneId: 'editor', candidate: {layoutId: 'editor.floating', pluginId: 'editor-floating-layout'}, reason: 'configured',
    }));
    await expect(compact).toBeVisible();
    await expect(standard).toHaveCount(0);
    const layers = page.locator('#designer-ds-content .base-text-component');
    await compact.getByRole('button', {name: '添加基础文本', exact: true}).click();
    await expect(layers).toHaveCount(1);
    await stopPlugin(page, 'fixture-compact-toolbar');
    await expect(compact).toHaveCount(0);
    await standard.getByRole('button', {name: '添加基础文本', exact: true}).click();
    await expect(layers).toHaveCount(2);
    await stopPlugin(page, 'editor-toolbar');
    await expect(standard).toHaveCount(0);
    await expect(compact).toHaveCount(0);
    await expect(page.getByRole('group', {name: '画布缩放'})).toBeVisible();
});

test('同一次应用运行中，进入项目和打开蓝图分别按场景及项目选型', async ({page}) => {
    await page.route(url => url.pathname === '/src/index.tsx', async route => {
        const url = new URL('/tests/e2e/fixtures/editor-layout-host.tsx', route.request().url());
        await route.fulfill({response: await route.fetch({url: url.href})});
    });
    const navigate = (path: string) => page.evaluate(async path => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        await (await startApplication()).get('router').navigate(path);
    }, path);

    await page.goto('/home/console');
    await expect(page.locator('.home-content')).toBeVisible();
    expect((await selectedLayouts(page)).map(item => item.sceneId)).toEqual(['workbench']);
    await navigate('/designer?id=columns-project');
    await expect(page.getByTestId('editor-columns').locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    expect((await selectedLayouts(page)).some(item => item.sceneId === 'blueprint')).toBe(false);
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();
    await expect(page.locator('.bp-header-title')).toBeVisible();
    expect(await selectedLayouts(page)).toContainEqual(expect.objectContaining({
        sceneId: 'blueprint', candidate: {layoutId: 'blueprint.workspace', pluginId: 'editor-blueprint-layout'},
    }));

    await navigate('/designer?id=floating-project');
    await expect(page.locator('.designer-workspace-shell #designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await expect(page.getByTestId('editor-columns')).toHaveCount(0);
    await expect(page.locator('.bp-header-title')).toHaveCount(0);
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '打开蓝图', exact: true}).click();
    await expect(page.getByTestId('compact-blueprint')).toBeVisible();
    await navigate('/home/console');
    await expect(page.locator('.home-content')).toBeVisible();
    await expect(page.getByRole('button', {name: '账号菜单'})).toBeVisible();
    await navigate('/designer?id=columns-project&layout=editor.floating');
    await expect(page.locator('.designer-workspace-shell #designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
});

test('可停用的编辑器区域退出后，当前项目和其他区域继续工作', async ({page}) => {
    await page.setViewportSize({width: 1600, height: 900});
    await page.goto('/designer?id=independent-regions');
    const artboard = page.locator('#designer-ds-content');
    await expect(artboard).toBeVisible({timeout: projectViewTimeout});
    const regions = [
        ['editor-project-identity', '.workspace-project-identity'],
        ['editor-project-actions', '.workspace-project-actions'],
        ['editor-edit-controls', '.workspace-footer-actions'],
        ['editor-dock', '.designer-left'],
        ['editor-zoom-controls', '.workspace-zoom-controls'],
        ['editor-toolbar', '.workspace-toolbar-container'],
        ['editor-project-status', '.workspace-footer-status'],
    ] as const;
    for (const [, selector] of regions) await expect(page.locator(selector)).toBeVisible();
    const [identity, projectActions, editControls, dock, zoom, toolbar, status] = await Promise.all(
        regions.map(async ([, selector]) => (await page.locator(selector).boundingBox())!),
    );
    const center = page.viewportSize()!.width / 2;
    expect(toolbar.x + toolbar.width / 2).toBeCloseTo(center, 0);
    expect(zoom.x + zoom.width / 2).toBeCloseTo(center, 0);
    expect(dock.x).toBeCloseTo(identity.x, 0);
    expect(editControls.x).toBeCloseTo(identity.x, 0);
    expect(status.x + status.width).toBeCloseTo(projectActions.x + projectActions.width, 0);
    expect(dock.y).toBeGreaterThan(identity.y + identity.height);
    expect(editControls.y).toBeGreaterThan(dock.y + dock.height);
    const rulers = page.getByRole('button', {name: '显示标尺'});
    const initialRulers = await rulers.getAttribute('aria-pressed');
    await rulers.click();
    await expect(rulers).toHaveAttribute('aria-pressed', String(initialRulers !== 'true'));
    await page.getByRole('button', {name: '重置视图'}).click();
    await expect(page.getByRole('textbox', {name: '缩放百分比'})).toHaveValue('100%');
    await page.getByRole('button', {name: '图层', exact: true}).click();
    await expect(page.locator('.designer-left-panel')).toBeVisible();
    await page.getByRole('button', {name: '添加基础文本', exact: true}).click();
    await expect(page.locator('.workspace-footer-status')).toContainText('图层 1');

    for (const [index, [plugin, selector]] of regions.entries()) {
        if (plugin === 'editor-project-actions') {
            await expect(stopPlugin(page, plugin)).rejects.toThrow('is required by plugins');
            await expect(page.locator(selector)).toBeVisible();
            continue;
        }
        await stopPlugin(page, plugin);
        await expect(page.locator(selector)).toHaveCount(0);
        if (plugin === 'editor-dock') await expect(page.getByRole('button', {name: '打开组件库'})).toHaveCount(0);
        for (const [, remaining] of regions.slice(index + 1)) await expect(page.locator(remaining)).toBeVisible();
        await expect(artboard.locator('.base-text-component')).toHaveCount(1);
    }
});

test('画布设置打开后可以操作，关闭后继续编辑原蓝图', async ({page}) => {
    await page.goto('/designer?id=independent-blueprint-dialog');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const settings = page.locator('.datavisool-header-canvas-config-dialog');
    const blueprint = page.locator('.bp-header-title');

    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();
    await expect(blueprint).toHaveText('蓝图编辑器');
    await page.keyboard.press('ControlOrMeta+Digit2');
    await expect(settings).toBeVisible();
    await expect(blueprint).toHaveText('蓝图编辑器');
    await settings.getByRole('button', {name: '关闭', exact: true}).click();
    await expect(settings).toHaveCount(0);
    await page.getByRole('button', {name: '返回编辑器', exact: true}).click();
    await expect(blueprint).toHaveCount(0);
});

test('设置按钮和快捷键直接切换弹窗，三个设置插件可单独停用', async ({page}) => {
    await page.goto('/designer?id=independent-workspace-settings');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});

    const toolbar = page.locator('.workspace-toolbar-group.workspace-toolbar-settings');
    const settings = [
        ['editor-canvas-settings', '画布设置', '.datavisool-header-canvas-config-dialog', 'ControlOrMeta+Digit2'],
        ['editor-theme-settings', '主题设置', '.datavisool-theme-config-global-dialog', 'ControlOrMeta+Digit3'],
        ['editor-global-filter', '全局滤镜', '.datavisool-global-filter-dialog', undefined],
    ] as const;
    await expect(toolbar.getByRole('button')).toHaveCount(settings.length);
    for (const [index, [, label]] of settings.entries()) {
        await expect(toolbar.getByRole('button').nth(index)).toHaveAccessibleName(label);
    }

    for (const [index, [plugin, label, selector, shortcut]] of settings.entries()) {
        const button = page.getByRole('button', {name: label, exact: true});
        const dialog = page.locator(selector);
        if (shortcut) {
            await page.keyboard.press(shortcut);
            await expect(dialog).toBeVisible();
            await page.keyboard.press(shortcut);
            await expect(dialog).toHaveCount(0);
        }
        await button.click();
        await expect(dialog).toBeVisible();
        if (plugin === 'editor-theme-settings') {
            await dialog.getByRole('button', {name: '自定义主题'}).click();
            await expect(page.locator('.datavisool-theme-editor-modal')).toBeVisible();
        }
        await stopPlugin(page, plugin);
        await expect(button).toHaveCount(0);
        if (shortcut) await page.keyboard.press(shortcut);
        await expect(dialog).toHaveCount(0);
        if (plugin === 'editor-theme-settings') await expect(page.locator('.datavisool-theme-editor-modal')).toHaveCount(0);
        for (const [, remaining] of settings.slice(index + 1)) {
            await expect(page.getByRole('button', {name: remaining, exact: true})).toBeVisible();
        }
    }
    await expect(toolbar).toHaveCount(0);
    await expect(canvas).toBeVisible();
});

test('主题设置按需渲染，在当前项目中独立开关', async ({page}) => {
    let themeRequests = 0;
    page.on('request', request => {
        if (new URL(request.url()).pathname.endsWith('/editor-theme-settings/ThemeHdItemImpl.tsx')) themeRequests++;
    });

    await page.goto('/designer?id=theme-view-first');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    const themeButton = page.getByRole('button', {name: '主题设置', exact: true});
    const theme = page.locator('.datavisool-theme-config-global-dialog');
    const canvasSettings = page.locator('.datavisool-header-canvas-config-dialog');
    await expect(theme).toHaveCount(0);
    expect(themeRequests).toBe(0);

    await themeButton.click();
    await expect(theme).toBeVisible();
    expect(themeRequests).toBe(1);

    await page.keyboard.press('ControlOrMeta+Digit2');
    await expect(canvasSettings).toBeVisible();
    await expect(theme).toBeVisible();
    await page.keyboard.press('ControlOrMeta+Digit2');
    await expect(canvasSettings).toHaveCount(0);
    await expect(theme).toBeVisible();

    await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        await (await startApplication()).get('router').navigate('/designer?id=theme-view-second');
    });
    await expect(page).toHaveTitle('项目 theme-view-second', {timeout: projectViewTimeout});
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    await expect(theme).toHaveCount(0);
    await themeButton.click();
    await expect(theme).toBeVisible();
    await theme.getByRole('button', {name: '取消', exact: true}).click();
    await expect(theme).toHaveCount(0);
});

test('主画布、图层列表和蓝图共享右键菜单，键盘和右键平移各自生效', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/designer?id=shared-context-menu');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    const contextBinding = await page.evaluate(async () => {
        const {getContext} = await import(/* @vite-ignore */ '/src/visloom/index.ts');
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const runtime = await startApplication();
        const context = getContext();
        return {
            sameContext: context === runtime.context,
            onWindow: Object.values(Object.getOwnPropertyDescriptors(window)).some(({value}) => value === context),
        };
    });
    expect(contextBinding).toEqual({sameContext: true, onWindow: false});
    await page.getByRole('button', {name: '添加基础文本'}).click();
    const textLayer = canvas.locator('.datavisool-comp-item[data-type="BaseText"]');
    await expect(textLayer).toBeVisible();

    const canvasMenu = page.getByRole('menu', {name: '画布操作', exact: true});
    await textLayer.click({button: 'right', timeout: 10_000});
    const chooseLayer = canvasMenu.getByRole('menuitem', {name: '选择图层'});
    await expect(chooseLayer).toBeFocused();
    await expect(canvasMenu.getByRole('menuitem', {name: '打开 DevTools'})).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    const layers = page.getByRole('menu', {name: '选择图层', exact: true});
    await expect(layers.getByRole('menuitem')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(chooseLayer).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(canvasMenu).toHaveCount(0);

    const beforePan = (await textLayer.boundingBox())!;
    await page.mouse.move(beforePan.x + 10, beforePan.y + 10);
    await page.mouse.down({button: 'right'});
    await page.mouse.move(beforePan.x + 50, beforePan.y + 30, {steps: 5});
    await page.mouse.up({button: 'right'});
    await expect.poll(async () => (await textLayer.boundingBox())!.x).toBeCloseTo(beforePan.x + 40, 0);
    await expect(canvasMenu).toHaveCount(0);

    const templateDialog = page.getByRole('dialog', {name: '存为模板'});
    await textLayer.click({button: 'right'});
    await canvasMenu.getByRole('menuitem', {name: '存为模板'}).click();
    await expect(templateDialog).toBeVisible();
    await templateDialog.getByRole('button', {name: '取消'}).click();
    await expect(templateDialog).toHaveCount(0);

    await page.getByRole('button', {name: '图层', exact: true}).click();
    const layerList = page.locator('.layer-items');
    const layerRow = layerList.locator('.layer-item').first();
    await expect(layerRow).toBeVisible();
    const layerMenu = page.getByRole('menu', {name: '图层操作', exact: true});
    await layerList.focus();
    await page.keyboard.press('Shift+F10');
    await expect(layerMenu.getByRole('menuitem', {name: '克隆'})).toBeFocused();
    await expect(layerMenu.getByRole('menuitem', {name: '打开 DevTools'})).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(layerList).toBeFocused();

    await layerRow.click({button: 'right'});
    await layerMenu.getByRole('menuitem', {name: '存为模板'}).click();
    await expect(templateDialog).toBeVisible();
    await templateDialog.getByRole('button', {name: '取消'}).click();
    await expect(templateDialog).toHaveCount(0);
    await layerRow.click({button: 'right'});
    await expect(layerMenu).toBeVisible();
    await stopPlugin(page, 'editor-template-library');
    await expect(layerMenu.getByRole('menuitem', {name: '存为模板'})).toHaveCount(0);
    await expect(layerMenu.getByRole('menuitem', {name: '克隆'})).toBeVisible();
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();
    await expect(layerMenu).toHaveCount(0);

    const blueprint = page.locator('.blue-print-canvas');
    const blueprintMenu = page.getByRole('menu', {name: '蓝图操作', exact: true});
    await blueprint.click({button: 'right', position: {x: 620, y: 280}});
    await expect(blueprintMenu).toBeVisible();
    await expect(blueprintMenu.getByRole('menuitem', {name: '打开 DevTools'})).toHaveCount(0);
    await blueprintMenu.getByRole('menuitem', {name: '条件判断'}).click();
    const node = blueprint.locator('.bp-node-container');
    await expect(node).toHaveCount(1);
    const original = (await node.boundingBox())!;
    const region = (await blueprint.boundingBox())!;
    expect(original.x).toBeCloseTo(region.x + 620, 0);
    expect(original.y).toBeCloseTo(region.y + 280, 0);

    await page.mouse.move(region.x + 700, region.y + 460);
    await page.mouse.down({button: 'right'});
    await page.mouse.move(region.x + 760, region.y + 500, {steps: 6});
    await page.mouse.up({button: 'right'});
    await expect.poll(async () => (await node.boundingBox())!.x).toBeCloseTo(original.x + 60, 0);
    await expect(blueprintMenu).toHaveCount(0);
    await node.click();
    await blueprint.click({button: 'right', position: {x: 700, y: 460}});
    await blueprintMenu.getByRole('menuitem', {name: '删除', exact: true}).click();
    await expect(node).toHaveCount(0);
});

test('项目设置、AI 控制台、图层搜索和蓝图删除直接执行快捷键回调', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.route('**/api/project/update', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.goto('/designer?id=direct-shortcut-handlers');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});

    const projectSettings = page.locator('.datavisool-header-project-set');
    await page.keyboard.press('ControlOrMeta+Digit1');
    await expect(projectSettings).toBeVisible();
    await page.keyboard.press('ControlOrMeta+Digit1');
    await expect(projectSettings).toHaveCount(0);

    const assistant = page.locator('.agent-workbench');
    await page.keyboard.press('ControlOrMeta+Alt+KeyA');
    await expect(assistant).toBeVisible();
    await stopPlugin(page, 'editor-ai');
    await expect(assistant).toHaveCount(0);

    const search = page.locator('.search-layer-dialog');
    await page.keyboard.press('ControlOrMeta+KeyF');
    await expect(search).toBeVisible();
    await stopPlugin(page, 'editor-layers');
    await expect(search).toHaveCount(0);

    await page.getByRole('button', {name: '添加基础文本'}).click();
    const textLayer = canvas.locator('.datavisool-comp-item[data-type="BaseText"]');
    await expect(textLayer).toHaveCount(1);
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();
    const blueprint = page.locator('.blue-print-canvas');
    await blueprint.click({button: 'right', position: {x: 620, y: 280}});
    await page.getByRole('menu', {name: '蓝图操作'}).getByRole('menuitem', {name: '条件判断'}).click();
    const node = blueprint.locator('.bp-node-container');
    await node.click();
    const deleteShortcut = await page.evaluate(() => /mac/i.test(navigator.platform) || /macintosh|mac os x/i.test(navigator.userAgent)
        ? 'Meta+Backspace' : 'Delete');
    await page.keyboard.press(deleteShortcut);
    await expect(node).toHaveCount(0);
    await expect(textLayer).toHaveCount(1);

    await page.getByRole('button', {name: '返回编辑器'}).click();
    await textLayer.click();
    await page.keyboard.press(deleteShortcut);
    await expect(textLayer).toHaveCount(0);

    const saved = page.waitForRequest('**/api/project/update');
    await page.keyboard.press('ControlOrMeta+KeyS');
    expect((await saved).postDataJSON()).toMatchObject({id: 'direct-shortcut-handlers'});
});

test('蓝图加载已保存页面，布局负责区域挂载、面板宽度和窄屏显隐', async ({page}) => {
    const id = 'blueprint-layout';
    const dataJson = JSON.stringify({...projectData, bluePrintManager: [
        {pageId: 'first-page', pageName: '已有流程'},
        {pageId: 'second-page', pageName: '备用流程'},
    ]});
    await page.route(`**/api/project/getProjectData/${id}`, route => route.fulfill({
        json: {code: 200, msg: '', data: {id, name: '蓝图布局测试', dataJson}},
    }));
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto(`/designer?id=${id}`);
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();

    const workspace = page.locator('.bp-workspace-shell');
    const pageLabel = workspace.locator('.bp-workspace-header .bp-header-page-name');
    const canvas = workspace.locator('.bp-workspace-canvas .blue-print-canvas');
    const library = workspace.locator('.bp-workspace-left');
    const config = workspace.locator('.bp-workspace-right');
    await expect(pageLabel).toHaveText('已有流程');
    await workspace.locator('.bp-workspace-footer').getByRole('tab', {name: '备用流程'}).click();
    await expect(pageLabel).toHaveText('备用流程');
    await expect(library.getByRole('button', {name: '图层节点', exact: true})).toHaveAttribute('aria-expanded', 'true');

    await canvas.click({button: 'right', position: {x: 480, y: 280}});
    await page.locator('.bp-context-menu .context-menu-item').filter({hasText: /^条件判断$/}).click();
    await canvas.locator('.bp-node-container').dblclick();
    await expect(config.locator('.bp-node-config-name')).toHaveText('条件判断');
    await expect(config).toHaveCSS('width', '304px');

    const resizeHandle = config.locator('.bp-right-resize-handle');
    await resizeHandle.hover();
    const {x, y, width, height} = (await resizeHandle.boundingBox())!;
    const resizeX = x + width / 2;
    const resizeY = y + height / 2;
    await page.mouse.move(resizeX, resizeY);
    await page.mouse.down();
    await page.mouse.move(resizeX - 90, resizeY);
    await page.mouse.up();
    await expect(config).toHaveCSS('width', '394px');

    await page.setViewportSize({width: 800, height: 900});
    await expect(library).toHaveClass(/bp-workspace-left--narrow-collapsed/);
    await expect(config).toHaveAttribute('aria-hidden', 'false');
    await library.getByRole('button', {name: '图层节点', exact: true}).click();
    await expect(config).toHaveAttribute('aria-hidden', 'true');
    await expect(library.getByRole('button', {name: '图层节点', exact: true})).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.locator('.bp-node-container')).toHaveCount(1);
});

test('停用蓝图插件撤销其入口并释放布局依赖，画布仍能添加并撤销', async ({page}) => {
    await page.goto('/designer?id=stop-blueprint');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    const blueprintButton = page.getByRole('button', {name: '打开蓝图编辑器', exact: true});
    await blueprintButton.click();
    await expect(page.locator('.bp-header-title')).toBeVisible();
    const blueprintCanvas = page.locator('.blue-print-canvas');
    await blueprintCanvas.click({button: 'right', position: {x: 490, y: 280}});
    await page.locator('.bp-context-menu .context-menu-item').filter({hasText: /^条件判断$/}).click();
    await blueprintCanvas.locator('.bp-node-container').dblclick();
    const resizeHandle = page.locator('.bp-right-resize-handle');
    await resizeHandle.hover();
    const originalCursor = await page.evaluate(() => document.body.style.cursor);
    await page.mouse.down();
    expect(await page.evaluate(() => document.body.style.cursor)).toBe('col-resize');

    const registrationState = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const application = await startApplication();
        const layoutStopError = await application.stopPlugin('editor-blueprint-layout').then(
            () => '', (error: Error) => error.message,
        );
        await application.stopPlugin('editor-blueprint');
        const layoutMountedAfterStop = document.querySelector('.bp-workspace-overlay') !== null;
        const cursorAfterStop = document.body.style.cursor;
        const layoutVersion = application.getPluginVersion('editor-blueprint-layout');
        await application.stopPlugin('editor-blueprint-layout');
        return {
            layoutStopError,
            layoutMountedAfterStop,
            cursorAfterStop,
            layoutVersion,
            layoutStopped: application.getPluginVersion('editor-blueprint-layout') === undefined,
        };
    });
    await page.mouse.up();
    expect(registrationState).toEqual({
        layoutStopError: "Plugin 'editor-blueprint-layout' is required by plugins: editor-blueprint.",
        layoutMountedAfterStop: false,
        cursorAfterStop: originalCursor,
        layoutVersion: '0.1.0',
        layoutStopped: true,
    });
    await expect(blueprintButton).toHaveCount(0);
    await expect(page.locator('.bp-workspace-overlay')).toHaveCount(0);

    const text = canvas.locator('.base-text-component');
    const toolbar = page.getByRole('toolbar', {name: '画布工具'});
    await toolbar.getByRole('button', {name: '添加基础文本'}).click();
    await expect(text).toHaveCount(1);
    await toolbar.getByRole('button', {name: '撤销', exact: true}).click();
    await expect(text).toHaveCount(0);
});

test('蓝图的五个控件按需加载并可各自停用，保留画布和当前页面', async ({page}) => {
    const controlModules = new Set<string>();
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        const match = path.match(/\/(BPPageTitle|BPLeft|BPActions|BPPageTabs|BPZoomControls)\.tsx$/);
        if (match) controlModules.add(match[1]);
    });
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/designer?id=blueprint-controls');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    expect(controlModules.size).toBe(0);
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();

    const workspace = page.locator('.bp-workspace-shell');
    const title = workspace.locator('.bp-header-title');
    const pageName = workspace.locator('.bp-header-page-name');
    const canvas = workspace.locator('.blue-print-canvas');
    const nodes = canvas.locator('.bp-node-container');
    const library = workspace.locator('.bp-left');
    const tabs = workspace.getByRole('tablist', {name: '蓝图页面'});
    const zoom = workspace.getByRole('group', {name: '画布缩放'});
    const config = workspace.locator('.bp-workspace-header').getByRole('button', {name: '节点配置', exact: true});
    const returnButton = workspace.getByRole('button', {name: '返回编辑器'});
    await expect(title).toHaveText('蓝图编辑器');
    await expect(library).toBeVisible();
    await expect(returnButton).toBeVisible();
    await expect(tabs).toBeVisible();
    await expect(zoom).toBeVisible();
    expect(controlModules.size).toBe(5);

    const scale = zoom.getByRole('textbox', {name: '缩放百分比'});
    await zoom.getByRole('button', {name: '放大画布'}).click();
    await expect(scale).toHaveValue('120%');
    await zoom.getByRole('button', {name: '适配全部节点'}).click();
    await expect(scale).toHaveValue('100%');

    await workspace.getByRole('button', {name: '新增页面'}).click();
    await tabs.getByRole('tab', {name: '新建页面'}).dblclick();
    const nameInput = tabs.getByRole('textbox', {name: '页面名称'});
    await nameInput.fill('控件测试页');
    await nameInput.press('Enter');
    await expect(pageName).toHaveText('控件测试页');

    await library.getByRole('button', {name: '功能节点'}).click();
    const condition = library.locator('[data-type="BPConditionNode"]');
    const timer = library.locator('[data-type="BPTimerNode"]');
    const startDrag = async (item: typeof condition) => {
        await item.hover();
        await page.mouse.down();
        await page.mouse.move(620, 300, {steps: 4});
    };
    await startDrag(condition);
    await page.mouse.up();
    await expect(nodes).toHaveCount(1);
    await nodes.dblclick();
    await expect(workspace.locator('.bp-node-config-name')).toHaveText('条件判断');
    await config.click();
    await expect(config).toHaveAttribute('aria-expanded', 'false');

    const stop = async (id: string) => {
        const version = await page.evaluate(async pluginId => {
            const entry = '/src/bootstrap/startApplication.ts';
            const {startApplication} = await import(/* @vite-ignore */ entry);
            const application = await startApplication();
            await application.stopPlugin(pluginId);
            return application.getPluginVersion(pluginId);
        }, id);
        expect(version).toBeUndefined();
    };

    await stop('editor-blueprint-zoom-controls');
    await expect(zoom).toHaveCount(0);
    await expect(tabs).toBeVisible();

    const bodyStyle = () => page.evaluate(() => ({
        cursor: document.body.style.cursor,
        userSelect: document.body.style.userSelect,
    }));
    const beforeDrag = await bodyStyle();
    await startDrag(timer);
    const dragPreview = page.locator('.bp-node-library-drag-preview');
    await expect(dragPreview).toHaveText('定时器');
    await stop('editor-blueprint-node-library');
    await expect(dragPreview).toHaveCount(0);
    expect(await bodyStyle()).toEqual(beforeDrag);
    await page.mouse.up();
    await expect(library).toHaveCount(0);
    await expect(nodes).toHaveCount(1);

    const deleteDialog = page.getByRole('dialog', {name: '删除页面'});
    const openDeleteDialog = async () => {
        await workspace.getByRole('button', {name: '页面操作 控件测试页'}).click();
        await page.getByRole('menuitem', {name: '删除页面', exact: true}).click();
        await expect(deleteDialog).toBeVisible();
    };
    await openDeleteDialog();
    await deleteDialog.getByRole('button', {name: '取消'}).click();
    await expect(deleteDialog).toHaveCount(0);
    await openDeleteDialog();
    await stop('editor-blueprint-page-tabs');
    await expect(tabs).toHaveCount(0);
    await expect(deleteDialog).toHaveCount(0);
    await expect(pageName).toHaveText('控件测试页');
    await expect(nodes).toHaveCount(1);

    const actionsBox = await returnButton.boundingBox();
    await stop('editor-blueprint-page-title');
    await expect(title).toHaveCount(0);
    expect(await returnButton.boundingBox()).toEqual(actionsBox);
    await stop('editor-blueprint-actions');
    await expect(returnButton).toHaveCount(0);
    await expect(nodes).toHaveCount(1);

    await page.keyboard.press('ControlOrMeta+Digit2');
    const settings = page.locator('.datavisool-header-canvas-config-dialog');
    await expect(settings).toBeVisible();
    await expect(nodes).toHaveCount(1);
    await settings.getByRole('button', {name: '关闭', exact: true}).click();
    await expect(settings).toHaveCount(0);
    await expect(workspace).toBeVisible();
    await stop('editor-blueprint');
    await expect(workspace).toHaveCount(0);
});

test('快捷键说明通过项目菜单回调打开，停用插件撤销入口和弹窗', async ({page}) => {
    await page.goto('/designer?id=stop-shortcuts');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const more = page.getByRole('button', {name: '更多项目操作'});
    const helpMenuItem = page.getByRole('menuitem', {name: '快捷键说明', exact: true});
    const helpButton = page.getByRole('button', {name: '快捷键帮助', exact: true});
    const helpDialog = page.locator('.hotkey-modal');
    await more.click();
    await helpMenuItem.click();
    await expect(helpDialog).toBeVisible();
    await page.keyboard.press('ControlOrMeta+Digit4');
    await expect(helpDialog).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+Digit4');
    await expect(helpDialog).toBeVisible();
    await helpDialog.getByRole('button', {name: '关闭', exact: true}).click();
    await expect(helpDialog).toHaveCount(0);
    await helpButton.click();
    await expect(helpDialog).toBeVisible();

    await stopPlugin(page, 'editor-shortcuts');
    await expect(helpButton).toHaveCount(0);
    await expect(helpDialog).toHaveCount(0);
    await more.click();
    await expect(helpMenuItem).toHaveCount(0);
    await expect(page.getByRole('menuitem', {name: '保存项目', exact: true})).toBeVisible();
    await more.click();
    await page.keyboard.press('ControlOrMeta+Digit2');
    const canvasSettings = page.locator('.datavisool-header-canvas-config-dialog');
    await expect(canvasSettings).toHaveCount(0);
    await page.getByRole('button', {name: '画布设置', exact: true}).click();
    await expect(canvasSettings).toBeVisible();
});

test('更多操作菜单打开期间停用功能会立即撤回菜单项', async ({page}) => {
    await page.goto('/designer?id=unregister-open-menu');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button', {name: '更多项目操作'}).click();
    const openBlueprint = page.getByRole('menuitem', {name: '打开蓝图', exact: true});
    await expect(openBlueprint).toBeVisible();
    await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        await (await startApplication()).stopPlugin('editor-blueprint');
    });
    await expect(openBlueprint).toHaveCount(0);
    await expect(page.getByRole('menuitem', {name: '保存项目', exact: true})).toBeVisible();
});

test('更多项目操作按原顺序显示，循环容器和蓝图直接执行菜单回调', async ({page}) => {
    await page.goto('/designer?id=direct-project-menu');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});

    const more = page.getByRole('button', {name: '更多项目操作'});
    const menu = page.getByRole('menu', {name: '更多项目操作'});
    const returnToProject = menu.getByRole('menuitem', {name: '返回主项目', exact: true});
    await more.click();
    await expect(menu.getByRole('menuitem')).toHaveText([
        '保存项目', '导入项目', '导出项目', '画布修复', '本地自动存储恢复',
        '设置封面快照', '快捷键说明', '创建循环容器', '打开蓝图',
    ]);
    await menu.getByRole('menuitem', {name: '创建循环容器', exact: true}).click();
    await expect(canvas.locator('.datavisool-comp-item[data-type="LoopContainer"]')).toHaveCount(1);

    await page.getByRole('button', {name: '图层', exact: true}).click();
    await page.locator('.layer-items .layer-item').filter({hasText: '循环容器'}).click({button: 'right'});
    await page.locator('.canvas-context-menu .context-menu-item').filter({hasText: '循环容器'}).click();
    await expect(canvas).toHaveClass(/canvas-transparent/);
    await more.click();
    await expect(menu.getByRole('menuitem').first()).toHaveText('返回主项目');
    await returnToProject.click();
    await expect(canvas).not.toHaveClass(/canvas-transparent/);

    await more.click();
    await expect(returnToProject).toHaveCount(0);
    await menu.getByRole('menuitem', {name: '打开蓝图', exact: true}).click();
    await expect(page.locator('.bp-header-title')).toHaveText('蓝图编辑器');
});

test('画布修复自行注册菜单，停用后已执行的修复仍可撤销重做', async ({page}) => {
    const first = 'repair-first';
    const orphan = 'repair-orphan';
    const layer = (id: string, y: number, order: number) => ({
        id, name: id, type: 'BaseText', x: 40, y, width: 180, height: 60, order,
    });
    const config = (id: string) => ({
        base: {id, name: id, type: 'BaseText'},
        style: {fontSize: 16, lineHeight: 1, color: '#ffffff', fontFamily: 'sans-serif'},
        data: {sourceType: 'static', value: id},
    });
    const dataJson = JSON.stringify({...projectData, layerManager: {
        layerHeader: first, layerTail: orphan,
        layerConfigs: {[first]: layer(first, 40, 1), [orphan]: layer(orphan, 120, 2)},
        elemConfigs: {[first]: config(first), [orphan]: config(orphan)},
    }});
    await page.route('**/api/project/getProjectData/repair-menu', route => route.fulfill({
        json: {code: 200, msg: '', data: {id: 'repair-menu', name: '修复测试', dataJson}},
    }));
    await page.goto('/designer?id=repair-menu');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    const textLayers = canvas.locator('.datavisool-comp-item[data-type="BaseText"]');
    await expect(textLayers).toHaveCount(1);
    const more = page.getByRole('button', {name: '更多项目操作'});
    const repair = page.getByRole('menuitem', {name: '画布修复', exact: true});
    const dialog = page.locator('.canvas-repair-modal-dialog');

    await more.click();
    await repair.click();
    await expect(dialog.getByRole('status')).toHaveText('发现 1 处链路异常，1 个孤儿节点');
    await expect(dialog.getByRole('region', {name: '链路异常'}).getByRole('button', {name: '修复尾指针'})).toBeVisible();
    const row = dialog.getByRole('region', {name: '孤儿节点'}).getByRole('listitem');
    await row.locator('summary').click();
    await expect(row.getByText('BaseText', {exact: true})).toBeVisible();
    await row.getByRole('button', {name: '定位'}).click();
    await expect.poll(() => page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        return (await startApplication()).get('editorCanvas').readSelection().ids;
    })).toEqual([orphan]);
    await dialog.getByRole('button', {name: '追加到画布前端', exact: true}).click();
    await expect(dialog).toHaveCount(0);
    await expect(textLayers).toHaveCount(2);

    await more.click();
    await repair.click();
    await expect(dialog.getByRole('heading', {name: '链路正常'})).toBeVisible();
    await expect(dialog.locator('dd')).toHaveText(['2', '2', '0', '0']);
    await expect.poll(() => dialog.locator('img').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    await expect(dialog.getByRole('button', {name: /修复尾指针|追加到画布前端|删除全部孤儿节点/})).toHaveCount(0);
    await stopPlugin(page, 'editor-canvas-repair');
    await expect(dialog).toHaveCount(0);
    await more.click();
    await expect(repair).toHaveCount(0);
    await expect(page.getByRole('menuitem', {name: '保存项目', exact: true})).toBeVisible();
    await more.click();

    const toolbar = page.getByRole('toolbar', {name: '画布工具'});
    await toolbar.getByRole('button', {name: '撤销', exact: true}).click();
    await expect(textLayers).toHaveCount(1);
    await toolbar.getByRole('button', {name: '重做', exact: true}).click();
    await expect(textLayers).toHaveCount(2);
});

for (const missingTail of [true, false]) {
    test(`画布修复在窄屏处理${missingTail ? '缺失' : '错误'}尾指针，再单独处理孤儿节点`, async ({page}) => {
        const orphan = 'orphan-' + 'x'.repeat(80);
        const dataJson = JSON.stringify({...projectData, layerManager: {
            layerHeader: 'first', layerTail: missingTail ? undefined : orphan,
            layerConfigs: {
                first: {id: 'first', type: 'BaseText', name: '标题', width: 100, height: 30, x: 0, y: 0, order: 1},
                [orphan]: {id: orphan, type: 'BaseText', name: '很长的图层名称'.repeat(10), order: 2},
            },
            elemConfigs: {
                first: {base: {id: 'first', type: 'BaseText'}, data: {sourceType: 'static', value: '标题'}},
                [orphan]: {base: {id: orphan, type: 'BaseText'}, data: {sourceType: 'static', value: '内容'}},
            },
        }});
        await page.route('**/api/project/getProjectData/repair-narrow', route => route.fulfill({
            json: {code: 200, msg: '', data: {id: 'repair-narrow', name: '修复测试', dataJson}},
        }));
        await page.goto('/designer?id=repair-narrow');
        await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
        const dialog = page.locator('.canvas-repair-modal-dialog');
        const open = async () => {
            await page.getByRole('button', {name: '更多项目操作'}).click();
            await page.getByRole('menuitem', {name: '画布修复', exact: true}).click();
            await expect(dialog).toBeVisible();
        };
        await open();
        await page.setViewportSize({width: 320, height: 568});
        await expect(dialog.getByText(missingTail ? '尾指针缺失' : '尾指针不一致', {exact: true})).toBeVisible();
        await expect(dialog.getByRole('button', {name: '追加到画布前端'})).toBeInViewport({ratio: 1});
        const scrollRegion = dialog.locator('.canvas-repair-scroll-region');
        expect(await scrollRegion.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await dialog.getByRole('button', {name: '修复尾指针'}).click();
        await expect(dialog).toHaveCount(0);
        await open();
        await expect(dialog.getByRole('region', {name: '链路异常'})).toHaveCount(0);
        await dialog.getByRole('button', {name: '删除全部孤儿节点'}).click();
        await expect(dialog).toHaveCount(0);
        await open();
        await expect(dialog.locator('dd')).toHaveText(['1', '1', '0', '0']);
        await dialog.locator('.canvas-repair-footer-actions').getByRole('button', {name: '关闭'}).click();
        await expect(dialog).toHaveCount(0);
    });
}

test('保存、导入和导出可以分别停用', async ({page}) => {
    const projectId = 'independent-project-operations';
    const projectName = '拆分测试项目';
    await page.route('**/api/project/update', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.route(url => [`/api/project/getProjectData/${projectId}`, `/api/project/getProjectInfo/${projectId}`].includes(url.pathname), route => route.fulfill({
        json: {code: 200, msg: '', data: {id: projectId, name: projectName, pid: null, dataJson: JSON.stringify(projectData)}},
    }));
    await page.route('**/api/export/exportProject', route => route.fulfill({
        contentType: 'application/zip', body: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
    }));
    await page.goto(`/designer?id=${projectId}`);
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    const more = page.getByRole('button', {name: '更多项目操作'});
    const save = page.getByRole('menuitem', {name: '保存项目', exact: true});
    const importProject = page.getByRole('menuitem', {name: '导入项目', exact: true});
    const exportProject = page.getByRole('menuitem', {name: '导出项目', exact: true});

    await more.click();
    const chooser = page.waitForEvent('filechooser');
    await importProject.click();
    await (await chooser).setFiles({name: 'fixture.zip', mimeType: 'application/zip', buffer: Buffer.from('fixture')});
    const importDialog = page.getByRole('dialog', {name: '导入项目'});
    await expect(importDialog).toBeVisible();
    await stopPlugin(page, 'editor-project-import');
    await expect(importDialog).toHaveCount(0);

    await more.click();
    await expect(importProject).toHaveCount(0);
    await exportProject.click();
    const exportDialog = page.getByRole('dialog', {name: '导出选项'});
    await exportDialog.getByRole('checkbox', {name: '整包加密'}).press('Space');
    const exportRequest = page.waitForRequest('**/api/export/exportProject');
    const download = page.waitForEvent('download');
    await exportDialog.getByRole('button', {name: '下一步'}).click();
    expect((await exportRequest).postDataJSON()).toMatchObject({id: projectId, name: projectName});
    const archive = await download;
    expect(archive.suggestedFilename()).toBe(`${projectName}.zip`);
    expect(await archive.failure()).toBeNull();

    await more.click();
    await stopPlugin(page, 'editor-project-export');
    await expect(exportProject).toHaveCount(0);
    await save.click();
    await expect(page.getByRole('button', {name: /^已保存 /})).toBeVisible();

    await page.evaluate(async id => {
        const entry = '/src/plugins/editor-project-auto-save/AutoSaveManager.ts';
        const {singleSave} = await import(/* @vite-ignore */ entry);
        const content = JSON.stringify({dataJson: JSON.stringify({canvasManager: {width: 912, height: 480}})});
        await singleSave(`DATAVISOOL_${id}`, () => content, () => ({id, name: '旧版快照'}));
    }, projectId);
    await more.click();
    const restore = page.getByRole('menuitem', {name: '本地自动存储恢复'});
    await restore.click();
    const restoreDialog = page.locator('.restore-local-storage-modal');
    await expect(restoreDialog).toBeVisible();
    await stopPlugin(page, 'editor-project-save');
    await restoreDialog.getByRole('button', {name: /旧版快照/}).click();
    await restoreDialog.getByRole('button', {name: '恢复', exact: true}).click();
    await expect(restoreDialog).toHaveCount(0);
    await expect.poll(() => page.evaluate(() =>
        window.DATAVISOOL_ENV.currentManager.canvasManager.canvasConfig.width,
    )).toBe(912);
    await more.click();
    await expect(save).toHaveCount(0);
    await expect(restore).toBeVisible();
    await expect(page.getByRole('button', {name: '预览项目'})).toBeDisabled();
    await expect(page.getByRole('button', {name: '发布项目'})).toBeEnabled();
    await expect(canvas).toBeVisible();
});

test('本地自动存储按时备份并可独立停用', async ({page}) => {
    await page.clock.install();
    await page.route('**/api/project/update', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.route('**/snapshot-network-failure', route => route.abort('failed'));
    await page.goto('/designer?id=local-auto-save');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const readSnapshotNames = () => page.evaluate(async () => {
        const entry = '/src/plugins/editor-project-auto-save/AutoSaveManager.ts';
        const {restoreAutoSave} = await import(/* @vite-ignore */ entry);
        return (await restoreAutoSave('DATAVISOOL_local-auto-save')).map((snapshot: {meta: {name: string}}) => snapshot.meta.name);
    });
    const triggerNetworkFailure = () => page.evaluate(() => fetch('/snapshot-network-failure').catch(() => {}));

    await page.clock.fastForward(5 * 60 * 1000);
    await expect.poll(readSnapshotNames).toEqual(['项目 local-auto-save']);
    await triggerNetworkFailure();
    await expect.poll(readSnapshotNames).toEqual(['项目 local-auto-save', '紧急错误备份']);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('PROJECT_ERROR_local-auto-save'))).toBe('1');

    const more = page.getByRole('button', {name: '更多项目操作'});
    const restore = page.getByRole('menuitem', {name: '本地自动存储恢复'});
    const dialog = page.locator('.restore-local-storage-modal');
    await page.reload();
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.clock.fastForward(2000);
    await expect(dialog.getByText('错误快照恢复')).toBeVisible();
    await stopPlugin(page, 'editor-project-auto-save');
    await expect(dialog).toHaveCount(0);
    await more.click();
    await expect(restore).toHaveCount(0);
    await page.getByRole('menuitem', {name: '保存项目', exact: true}).click();
    await expect(page.getByRole('button', {name: /^已保存 /})).toBeVisible();
    await page.clock.fastForward(5 * 60 * 1000);
    await triggerNetworkFailure();
    expect(await readSnapshotNames()).toEqual(['项目 local-auto-save', '紧急错误备份']);
});

test('封面插件注册入口、上传预览图片并可独立停用', async ({page}) => {
    await page.route('**/api/project/cover', route => route.fulfill({
        json: {code: 200, msg: '', data: '/cover/fixture.png'},
    }));
    await page.route('**/api/project/update', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.goto('/designer?id=cover-plugin');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});

    const more = page.getByRole('button', {name: '更多项目操作'});
    const cover = page.getByRole('menuitem', {name: '设置封面快照', exact: true});
    const dialog = page.locator('.cover-config-modal');
    await more.click();
    await cover.click();
    await expect(dialog.getByText('封面设置', {exact: true})).toBeVisible();
    await dialog.locator('input[type=file]').setInputFiles({
        name: 'fixture.png',
        mimeType: 'image/png',
        buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf68AAAAASUVORK5CYII=', 'base64'),
    });
    await expect(dialog.getByRole('img', {name: '封面预览'})).toBeVisible();
    const uploading = page.waitForRequest('**/api/project/cover');
    await dialog.getByRole('button', {name: '保存封面'}).click();
    const form = (await uploading).postData();
    expect(form).toContain('name="file"; filename="fixture.png"');
    expect(form).toContain('name="id"\r\n\r\ncover-plugin');
    await expect(dialog).toHaveCount(0);

    await more.click();
    await cover.click();
    await expect(dialog).toBeVisible();
    await stopPlugin(page, 'editor-project-cover');
    await expect(dialog).toHaveCount(0);
    await more.click();
    await expect(cover).toHaveCount(0);
    await expect(page.getByRole('menuitem', {name: '本地自动存储恢复'})).toBeVisible();
    await page.getByRole('menuitem', {name: '保存项目', exact: true}).click();
    await expect(page.getByRole('button', {name: /^已保存 /})).toBeVisible();
});

test('发布插件直接打开弹窗，停用时取消发布且项目仍能保存', async ({page}) => {
    let completeRelease!: () => void;
    const pendingResponse = new Promise<void>(resolve => { completeRelease = resolve; });
    let releaseCalls = 0;
    await page.route('**/api/release/release', async route => {
        if (++releaseCalls > 1) await pendingResponse;
        await route.fulfill({json: {code: 200, msg: '', data: '42'}}).catch(() => {});
    });
    await page.route('**/api/project/update', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.goto('/designer?id=9201');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});

    const openRelease = page.getByRole('button', {name: '发布项目', exact: true});
    const dialog = page.locator('.datavisool-header-release-config-dialog');
    const submit = dialog.getByRole('button', {name: '发布项目', exact: true});
    try {
        await openRelease.click();
        await expect(dialog).toBeVisible();
        const released = page.waitForRequest('**/api/release/release');
        await submit.click();
        expect((await released).postDataJSON()).toMatchObject({
            projectId: '9201', releaseType: 'OVERWRITE', contentRevision: 0, encrypt: false, dependencies: [{id: '9201'}],
        });
        await expect(dialog.getByRole('button', {name: '查看发布'})).toBeVisible();
        await dialog.getByRole('button', {name: '关闭', exact: true}).last().click();
        await expect(dialog).toHaveCount(0);

        await openRelease.click();
        const started = page.waitForRequest('**/api/release/release');
        await submit.click();
        const request = await started;
        const cancelled = page.waitForEvent('requestfailed', candidate => candidate === request);
        await stopPlugin(page, 'editor-project-release');
        expect((await cancelled).failure()?.errorText).toContain('ERR_ABORTED');
    } finally {
        completeRelease();
    }
    await expect(dialog).toHaveCount(0);
    await expect(openRelease).toHaveCount(0);
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目', exact: true}).click();
    await expect(page.getByRole('button', {name: /^已保存 /})).toBeVisible();
    await expect(canvas).toBeVisible();
});

test('重新打开同一个弹窗后旧实例的关闭回调失效', async ({page}) => {
    await page.goto('/designer?id=stale-dialog-close');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const {createProjectDialog} = await import(/* @vite-ignore */ '/src/shared/designer/createProjectDialog.tsx');
        const editorShell = (await startApplication()).get('editorShell');
        const closeCallbacks: Array<() => void> = [];
        const dialog = createProjectDialog(({onClose}: {onClose(): void}) => {
            if (!closeCallbacks.includes(onClose)) closeCallbacks.push(onClose);
            return null;
        }, () => true);
        const unregister = editorShell.registerProjectView({id: 'dialog-lifecycle', View: dialog.View});
        (window as any).__dialogLifecycle = {dialog, closeCallbacks, unregister};
    });
    await expect.poll(() => page.evaluate(() => (window as any).__dialogLifecycle.dialog.open())).toBe(true);
    await expect.poll(() => page.evaluate(() => (window as any).__dialogLifecycle.closeCallbacks.length)).toBe(1);
    await page.evaluate(() => {
        const {dialog} = (window as any).__dialogLifecycle;
        dialog.close();
        dialog.open();
    });
    await expect.poll(() => page.evaluate(() => (window as any).__dialogLifecycle.closeCallbacks.length)).toBe(2);
    const openAfterClose = (index: number) => page.evaluate(index => {
        const {dialog, closeCallbacks} = (window as any).__dialogLifecycle;
        closeCallbacks[index]();
        return dialog.isOpen();
    }, index);
    expect(await openAfterClose(0)).toBe(true);
    expect(await openAfterClose(1)).toBe(false);
    await page.evaluate(() => (window as any).__dialogLifecycle.unregister());
});

test('画布右键菜单按需加载模板保存窗口并提交选区', async ({page}) => {
    let formRequests = 0;
    await page.route('**/saveSelectionTemplate.tsx', async route => {
        formRequests++;
        await route.continue();
    });
    await page.route('**/api/template/create', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.goto('/designer?id=lazy-template-snapshot');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button', {name: '添加基础文本', exact: true}).click();
    const layer = canvas.locator('.datavisool-comp-item[data-type="BaseText"]');
    await expect(layer).toBeVisible();
    await layer.click({button: 'right'});
    const item = page.getByRole('menu', {name: '画布操作', exact: true}).getByRole('menuitem', {name: '存为模板'});
    await expect(item).toBeVisible();
    expect(formRequests).toBe(0);
    await item.click();

    const dialog = page.getByRole('dialog', {name: '存为模板'});
    await expect(dialog).toBeVisible();
    expect(formRequests).toBe(1);
    await dialog.getByPlaceholder('请输入模板名称').fill('选区测试模板');
    const saving = page.waitForRequest('**/api/template/create');
    await dialog.getByRole('button', {name: '确定', exact: true}).click();
    const request = await saving;
    expect(request.postData()).toContain('选区测试模板');
    expect(request.postData()).toContain('name="templateJson"');
    expect(request.postData()).toContain('"type":"BaseText"');
    await expect(dialog).toHaveCount(0);
});
