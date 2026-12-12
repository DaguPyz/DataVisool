/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test} from '@playwright/test';
import {switchLocale} from './fixtures/i18n';

const quickStart = '/docs/zh-cn/quick_start/quick_start';

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        const key = 'datavisool-i18n-locale';
        if (!localStorage.getItem(key)) localStorage.setItem(key, 'zh-CN');
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
});

test('切换语言后当前手册正文、目录和搜索一起更新', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto(quickStart);
    const article = page.getByRole('main');
    await expect(article.getByRole('heading', {name: '快速开始', exact: true})).toBeVisible({timeout: 10_000});
    await page.getByRole('button', {name: '切换到英文文档'}).click();
    await expect(article.getByRole('heading', {name: 'Quick Start', exact: true})).toBeVisible();
    await expect(article.getByText(/Use one chart to walk through/)).toBeVisible();
    await expect(page.getByRole('navigation', {name: 'On this page'}).getByRole('link', {name: '1. Sign In'})).toBeVisible();
    await expect(page).toHaveURL(quickStart);

    await page.getByRole('button', {name: 'Search documentation'}).click();
    await page.getByRole('searchbox', {name: 'Search documentation'}).fill('1920');
    const hit = page.getByRole('dialog').getByRole('link').filter({hasText: 'Quick Start'}).first();
    await expect(hit).toHaveAttribute('href', /quick_start\/quick_start#.+/);
    await hit.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('navigation', {name: 'On this page'}).getByRole('link', {name: '1. Sign In'}).click();
    await expect.poll(() => page.evaluate(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.textContent)).toContain('Sign In');

    await page.getByRole('button', {name: 'Switch to Chinese documentation'}).click();
    await expect(article.getByRole('heading', {name: '快速开始', exact: true})).toBeVisible();
    await expect(page.getByRole('navigation', {name: '本页目录'})).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.textContent)).toContain('登录');
});

test('从工作台手册进入插件管理和开发指南，并按中文名称查询插件', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/docs/zh-cn/functions/home/home');
    const article = page.getByRole('main');
    await article.getByRole('link', {name: '插件管理', exact: true}).click();
    await expect(article.getByRole('heading', {name: '插件管理', exact: true})).toBeVisible();
    await article.getByRole('link', {name: '应用插件开发', exact: true}).click();
    await expect(article.getByRole('heading', {name: '应用插件开发', exact: true})).toBeVisible();
    await switchLocale(page, 'en-US');
    await expect(article.getByRole('heading', {name: 'Application Plugin Development'})).toBeVisible();
    await article.getByRole('link', {name: 'Plugin Management', exact: true}).click();
    await expect(article.getByRole('heading', {name: 'Plugin Management', exact: true})).toBeVisible();
    await switchLocale(page, 'zh-CN');
    await page.goto('/docs/zh-cn/develop/plugins');
    const picker = article.getByRole('combobox', {name: '选择插件'});
    await picker.click();
    await picker.fill('插件管理');
    await page.getByRole('option', {name: /^plugin-management ·/}).click();
    await expect(page).toHaveURL('/docs/zh-cn/develop/plugins?plugin=plugin-management');
});

test('插件专题随语言切换并保留源代码接口', async ({page}) => {
    await page.goto('/docs/zh-cn/develop/plugins/router');
    const article = page.getByRole('main');
    const signature = article.locator('pre code').filter({hasText: 'interface RouterService'});
    await expect(article.getByRole('heading', {name: '工厂签名', exact: true})).toBeVisible();
    const original = await signature.innerText();
    await switchLocale(page, 'en-US');
    await expect(article.getByRole('heading', {name: 'Factory Signature', exact: true})).toBeVisible();
    await expect(signature).toHaveText(original, {useInnerText: true});
    await page.reload();
    await expect(article.getByRole('heading', {name: 'Factory Signature', exact: true})).toBeVisible();
});

test('未登录读者能从文档首页搜索正文、分享章节并放大截图', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/docs');
    await expect(page).toHaveURL(/\/docs\/zh-cn$/);
    await expect(page.getByRole('heading', {level: 1})).toContainText('DataVisool');
    await expect(page.getByRole('link', {name: '返回工作台'})).toHaveAttribute('href', '/home/console');
    await page.getByRole('button', {name: '搜索文档'}).click();
    await page.getByRole('searchbox', {name: '搜索文档'}).fill('1920');
    const hit = page.getByRole('dialog').getByRole('link').filter({hasText: '快速开始'}).first();
    await expect(hit).toHaveAttribute('href', /quick_start\/quick_start#.+/);
    await hit.click();
    const url = new URL(page.url());
    expect(url.pathname).toBe(quickStart);
    await page.reload();
    await expect(page.getByRole('heading', {name: '快速开始', exact: true})).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
        const title = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        const top = title?.getBoundingClientRect().top ?? Infinity;
        return top >= 0 && top < innerHeight / 2;
    })).toBe(true);

    const screenshot = page.locator('main img').first();
    await screenshot.click();
    await expect(page.getByRole('dialog').locator('img')).toHaveAttribute('alt', 'DataVisool Web 登录页');
    await switchLocale(page, 'en-US');
    const englishPreview = page.getByRole('dialog', {name: 'DataVisool Web sign-in page'});
    await expect(englishPreview.locator('img')).toHaveAttribute('alt', 'DataVisool Web sign-in page');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('手机目录支持换页和页内跳转', async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.goto('/docs');
    await page.getByRole('button', {name: '打开目录'}).click();
    await page.getByRole('dialog').getByRole('link', {name: '快速开始', exact: true}).click();
    await expect(page).toHaveURL(new RegExp(quickStart + '$'));
    await expect(page.getByRole('heading', {name: '快速开始', exact: true})).toBeVisible();
    await page.getByRole('button', {name: '打开目录'}).click();
    await page.getByRole('dialog').getByRole('navigation', {name: '本页目录'}).getByRole('link').last().click();
    await expect(page).toHaveURL(/quick_start#.+/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('旧文档地址跳转到新文档', async ({page}) => {
    for (const [oldUrl, destination] of [
        ['/docs/#/deploy/windows常规部署/windows常规部署.md?id=_2-部署步骤', '/docs/zh-cn/deploy/web/windows'],
        ['/docs/archive/deploy/docker部署/Docker部署', '/docs/zh-cn/deploy/web/docker'],
        ['/docs/#/log/log', '/docs/zh-cn/upgrade/upgrade'],
        ['/docs/archive/unknown', '/docs/zh-cn'],
    ]) {
        await page.goto(oldUrl);
        await expect.poll(() => new URL(page.url()).pathname).toBe(destination);
    }
    await expect(page.getByRole('navigation', {name: '文档目录'})).not.toContainText('历史版本文档');
});

test('旧书签保留已改名的章节', async ({page}) => {
    for (const [bookmark, heading] of [
        ['/docs/#/quick_start/quick_start?id=_2-添加与摆放组件', '3. 添加组件并配置数据'],
        ['/docs/#/?id=项目仓库', '按任务查阅'],
    ]) {
        await page.goto(bookmark);
        await expect.poll(() => page.evaluate(() =>
            document.getElementById(decodeURIComponent(location.hash.slice(1)))?.textContent)).toBe(heading);
        await page.reload();
        await expect(page.getByRole('heading', {name: heading, exact: true})).toBeVisible();
    }
});

test('从折叠目录打开工作台设置，能显示中文文件名截图', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/docs');
    const chapters = page.getByRole('navigation', {name: '文档目录'});
    await chapters.getByRole('button', {name: '展开功能介绍'}).click();
    await chapters.getByRole('button', {name: '展开工作台'}).click();
    await chapters.getByRole('link', {name: '设置', exact: true}).click();
    await expect(page).toHaveURL(/\/functions\/home\/setting$/);
    const screenshot = page.locator('article img').first();
    await screenshot.scrollIntoViewIfNeeded();
    await expect.poll(() => screenshot.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(chapters.getByRole('link', {name: '设置', exact: true})).toHaveAttribute('aria-current', 'page');
});

test('插件专题通过目录和搜索展示生成的能力、路由和规则', async ({page}) => {
    const topic = '/docs/zh-cn/develop/plugins';
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/docs/zh-cn');
    const chapters = page.getByRole('navigation', {name: '文档目录'});
    const article = page.getByRole('main');
    const picker = article.getByRole('combobox', {name: '选择插件'});
    const openPluginDoc = async (id: string) => {
        await picker.click();
        await picker.fill(id);
        await page.getByRole('option', {name: new RegExp('^' + id + ' ·')}).click();
        await article.getByRole('link', {name: '查看插件文档'}).click();
    };

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await expect(page).toHaveURL(topic);
    await expect(article.getByRole('heading', {name: '插件依赖查询'})).toBeVisible();
    await expect(article.getByRole('region', {name: '当前插件'})).toContainText('project-loading');
    await expect(article.getByRole('region', {name: '依赖它的插件'}).getByRole('button')).toHaveCount(3);
    await expect(article.getByRole('region', {name: '它依赖的插件'}).getByRole('button')).toHaveCount(3);
    await expect(article.locator('path[data-from="project-loading"][data-to="designer-runtime"][data-kind="required"]')).toHaveCount(1);
    const versions = await page.evaluate(async () => {
        const runtimePath = '/src/bootstrap/startApplication.ts';
        const pluginsPath = '/src/bootstrap/appPlugins.ts';
        const docsPath = '/src/plugins/docs/content.ts';
        const [{startApplication}, {createAppPlugins}, {loadDocArticle}] = await Promise.all([
            import(/* @vite-ignore */ runtimePath),
            import(/* @vite-ignore */ pluginsPath),
            import(/* @vite-ignore */ docsPath),
        ]);
        const runtime = await startApplication();
        const catalog = (await loadDocArticle('develop/plugins')).plugins as {id: string; version: string}[];
        return createAppPlugins().map(({id, version}: {id: string; version: string}) => ({
            id, version, activeVersion: runtime.getPluginVersion(id), docVersion: catalog.find(p => p.id === id)?.version,
        }));
    });
    expect(versions.length).toBeGreaterThan(0);
    for (const {id, version, activeVersion, docVersion} of versions) {
        expect(activeVersion, id).toBe(version);
        expect(docVersion, id).toBe(version);
    }
    await picker.click();
    await expect(page.getByRole('option')).toHaveCount(versions.length);
    await picker.fill('editor-canvas');
    await page.getByRole('option', {name: /^editor-canvas ·/}).click();
    await article.getByRole('region', {name: '它依赖的插件'}).getByRole('button', {name: /再显示 .* 个插件/}).click();
    await expect(article.locator('path[data-from="editor-canvas"][data-to="editor-template-library"][data-kind="runtime"]')).toHaveCount(1);
    await openPluginDoc('router');
    await expect(page).toHaveURL(topic + '/router');
    await expect(article.getByText('ctx.get(routerKey)', {exact: true})).toBeVisible();
    await expect(article.getByText('@datavisool/sdk/plugin/contracts/router', {exact: true})).toBeVisible();
    await expect(article.locator('pre code').filter({hasText: 'interface RouterService'})).toContainText('registerRoutes');

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await openPluginDoc('navigation');
    await expect(page).toHaveURL(topic + '/navigation');
    await expect(article.getByRole('row', {name: /依赖.*workbenchPages.*workbench-route/})).toBeVisible();
    await expect(article.locator('pre code').filter({hasText: 'interface WorkbenchPagesService'})).toContainText('getMenuEntries');

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await openPluginDoc('workbench-route');
    await expect(page).toHaveURL(topic + '/workbench-route');
    await expect(article.locator('pre code').filter({hasText: 'interface WorkbenchPagesService'})).toContainText('registerPage');

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await openPluginDoc('home-layout');
    await expect(page).toHaveURL(topic + '/home-layout');
    await expect(article.getByRole('row', {name: /依赖.*layout.*layout-dispatcher/})).toBeVisible();
    const layoutCode = article.locator('pre code').filter({hasText: 'interface WorkbenchLayoutApi'});
    await expect(layoutCode).toContainText('readonly View: ComponentType<WorkbenchRouteViewProps>');
    await expect(layoutCode).toContainText('navigation: NavigationProps');

    await page.getByRole('button', {name: '搜索文档'}).click();
    await page.getByRole('searchbox', {name: '搜索文档'}).fill('login:form');
    await page.getByRole('dialog').getByRole('link', {name: /公开路由.*login/}).click();
    await expect(article.getByRole('heading', {name: 'login', exact: true})).toBeVisible();
    await expect(article.getByRole('row', {name: /login:root\s+\/$/})).toBeVisible();
    await expect(article.getByRole('row', {name: /login:form\s+\/login/})).toBeVisible();
    await expect(article.getByRole('row', {name: /依赖.*session.*session/})).toBeVisible();

    await article.getByRole('link', {name: '查看统一的插件规范'}).click();
    await expect(page).toHaveURL(topic + '/design');
    await expect(article.getByRole('heading', {name: '禁止事项', exact: true})).toBeVisible();
    await expect(article.getByRole('heading', {name: '停用清理', exact: true})).toBeVisible();
    await page.setViewportSize({width: 390, height: 844});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('手机上可按名称和能力查询，原地展开依赖并切换查询目标', async ({page}) => {
    const topic = '/docs/zh-cn/develop/plugins';
    await page.setViewportSize({width: 390, height: 844});
    await page.goto(topic);
    const picker = page.getByRole('combobox', {name: '选择插件'});
    await picker.click();
    await picker.fill('无此插件 xyz');
    await expect(page.getByText('没有匹配的插件，试试其他关键词。')).toBeVisible();
    await picker.fill('画布设置');
    await picker.press('Enter');
    await expect(page).toHaveURL(topic + '?plugin=editor-canvas-settings');
    await expect(page.getByText('该插件未对外提供能力。')).toBeVisible();
    await expect(page.getByText('没有插件直接依赖它')).toBeVisible();
    const shortcuts = page.getByRole('region', {name: '它依赖的插件'}).getByRole('button', {name: /editor-shortcuts/});
    await expect(shortcuts).toContainText('运行时依赖');
    await expect(page.locator('path[data-from="editor-canvas-settings"][data-to="editor-shortcuts"][data-kind="runtime"]')).toHaveCount(1);
    await shortcuts.press('Enter');
    await expect(shortcuts).toHaveAttribute('aria-expanded', 'true');
    await expect(page).toHaveURL(topic + '?plugin=editor-canvas-settings');
    await expect(page.getByRole('region', {name: '当前插件'})).toContainText('editor-canvas-settings');
    await expect(page.locator('.dv-plugin-edge[data-from="editor-shortcuts"][data-to="editor-history"]')).toHaveCount(1);
    await picker.click();
    await picker.fill('editor-shortcuts');
    await picker.press('Enter');
    await expect(page).toHaveURL(topic + '?plugin=editor-shortcuts');
    const incoming = page.getByRole('region', {name: '依赖它的插件'});
    const first = await incoming.locator('[data-plugin-id]').first().getAttribute('data-plugin-id');
    await incoming.getByRole('button', {name: /再显示/}).click();
    expect(await incoming.locator('[data-plugin-id]').count()).toBeGreaterThan(5);
    await expect(incoming.locator('[data-plugin-id]').first()).toHaveAttribute('data-plugin-id', first!);
    await page.goBack();
    await expect(page.getByRole('region', {name: '当前插件'})).toContainText('editor-canvas-settings');

    await picker.click();
    await picker.fill('DESIGNERPROJECTHOST');
    await picker.press('Enter');
    await expect(page).toHaveURL(topic + '?plugin=designer-runtime');
    await page.reload();
    const current = page.getByRole('region', {name: '当前插件'});
    await expect(current).toContainText('共享设计器运行时');
    await expect(current).toContainText('v0.1.0');
    const capabilities = page.getByRole('table', {name: '提供的能力'});
    await expect(capabilities.getByRole('columnheader')).toHaveText(['能力标识', '能力说明']);
    await expect(capabilities.getByRole('rowheader')).toHaveText([
        'designerRuntime', 'designerCatalog', 'designerProjectHost', 'designerLayerRenderers',
    ]);
    await expect(page.getByRole('region', {name: '它依赖的插件'}).getByRole('button', {name: /blueprint-runtime/}))
        .toContainText('blueprintRuntime');
    await expect(capabilities.getByRole('row', {name: /designerCatalog/}).getByRole('cell')).toContainText('初始配置');
    await page.getByRole('button', {name: '切换到英文文档'}).click();
    await expect(page.getByRole('region', {name: 'Selected plugin'})).toContainText('designer-runtime');
    await expect(page.getByRole('table', {name: 'Provided capabilities'})
        .getByRole('row', {name: /designerCatalog/}).getByRole('cell')).toContainText('default configuration');
    await expect(page.getByText('Runtime dependency', {exact: true})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('同一插件提供多项能力只画一个节点，文档搜索可直达目标插件', async ({page}) => {
    const topic = '/docs/zh-cn/develop/plugins';
    await page.goto(topic + '?plugin=designer-session');
    const providers = page.getByRole('region', {name: '它依赖的插件'});
    const runtime = providers.getByRole('button', {name: /designer-runtime/});
    await expect(runtime).toHaveCount(1);
    await expect(runtime).toContainText('designerRuntime · designerProjectHost');
    await expect(page.locator('path[data-from="designer-session"][data-to="designer-runtime"]')).toHaveCount(1);
    await page.getByRole('button', {name: '切换到浅色模式'}).click();
    await expect(page.locator('.dv-docs')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', {name: '搜索文档'}).click();
    await page.getByRole('searchbox', {name: '搜索文档'}).fill('共用项目加载框架');
    await page.getByRole('dialog').getByRole('link', {name: /project-loading/}).click();
    await expect(page).toHaveURL(topic + '?plugin=project-loading');
    await expect(page.getByRole('region', {name: '当前插件'})).toContainText('共用项目加载框架');
});

test('画布向两侧逐层展开，分支之间独立收起', async ({page}) => {
    const topic = '/docs/zh-cn/develop/plugins?plugin=project-loading';
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto(topic);
    const graph = page.getByRole('region', {name: '插件依赖图'});
    const node = (path: string) => graph.locator(`button[data-node-key="${path}"]`);
    const edge = (path: string) => graph.locator(`path[data-child="${path}"]`);
    const loader = 'dependents/edit-project-loader';
    await node(loader).click();
    await expect(edge(loader + '/datavisool-editor')).toHaveAttribute('data-from', 'datavisool-editor');
    await expect(edge(loader + '/backend-request')).toHaveCount(0);
    const runtime = 'dependencies/designer-runtime';
    const runtimeMessage = runtime + '/global-message';
    const backend = 'dependencies/backend-request';
    await node(runtime).click();
    await node(runtimeMessage).click();
    await node(runtimeMessage + '/ui').click();
    await expect(node(runtimeMessage + '/ui/error-ui')).toBeDisabled();
    await expect(edge(loader)).toHaveAttribute('data-kind', 'required');
    await expect(edge(runtime)).toHaveAttribute('data-kind', 'required');
    await expect(graph.locator('.dv-plugin-focus')).toHaveAttribute('data-plugin-id', 'project-loading');
    await expect(page).toHaveURL(topic);

    await node(backend).click();
    await node(backend + '/global-message').click();
    await expect(edge(runtimeMessage)).toHaveCount(1);
    await expect(edge(backend + '/global-message')).toHaveCount(1);
    expect(await graph.locator('.dv-plugin-edge').evaluateAll(paths => paths.every(element => {
        const path = element as SVGPathElement;
        const {parent, child} = path.dataset;
        const start = path.getPointAtLength(0);
        const end = path.getPointAtLength(path.getTotalLength());
        const left = child!.startsWith('dependents/');
        return (parent === 'root' || child!.startsWith(parent + '/')) &&
            (left ? start.x > end.x : start.x < end.x);
    }))).toBe(true);
    await node(runtime).click();
    await expect(edge(runtimeMessage)).toHaveCount(0);
    await expect(edge(backend + '/global-message/ui')).toHaveCount(1);
    await expect(edge(loader + '/datavisool-editor')).toHaveCount(1);
    await node(runtime).click();
    await expect(node(runtimeMessage)).toHaveAttribute('aria-expanded', 'false');
    await graph.getByRole('button', {name: '恢复初始图'}).click();
    await expect(graph.locator('.dv-plugin-edge')).toHaveCount(6);
    await expect(node(runtimeMessage)).toHaveCount(0);
});

test('循环依赖在当前路径结束，画布可拖动、缩放并定位回当前插件', async ({page}) => {
    await page.goto('/docs/zh-cn/develop/plugins?plugin=editor-canvas-settings');
    await page.getByRole('button', {name: '切换到英文文档'}).click();
    const graph = page.locator('.dv-plugin-graph');
    await expect(graph.getByRole('heading', {name: 'Plugin dependency graph'})).toBeVisible();
    const node = (path: string) => graph.locator(`button[data-node-key="${path}"]`);
    const shortcuts = 'dependencies/editor-shortcuts';
    const canvasBranch = shortcuts + '/editor-canvas';
    const template = canvasBranch + '/editor-template-library';
    await node(shortcuts).click();
    await node(canvasBranch).click();
    await node(template).click();
    const cycle = node(template + '/editor-canvas');
    await expect(cycle).toBeDisabled();
    await expect(cycle).toContainText('Cycle · already on this path');
    await expect(graph.locator('path[data-from="editor-canvas"][data-to="editor-template-library"]')).toHaveAttribute('data-kind', 'runtime');
    await expect(graph.locator('path[data-from="editor-template-library"][data-to="editor-canvas"]')).toHaveAttribute('data-kind', 'required');

    const surface = graph.getByRole('group', {name: 'Plugin dependency canvas'});
    await graph.getByRole('button', {name: 'Zoom out'}).click();
    await expect(graph.getByText('80%', {exact: true})).toBeVisible();
    await graph.getByRole('button', {name: 'Center on selected plugin'}).click();
    await surface.scrollIntoViewIfNeeded();
    const before = await surface.evaluate(element => element.scrollLeft);
    const box = (await surface.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 95, box.y + 80, {steps: 5});
    await page.mouse.up();
    expect(await surface.evaluate(element => element.scrollLeft)).toBeGreaterThan(before + 50);
    await graph.getByRole('button', {name: 'Center on selected plugin'}).click();
    expect((await surface.evaluate(element => element.scrollLeft))).toBeCloseTo(before, 0);
    await expect(node(template)).toHaveAttribute('aria-expanded', 'true');
});
