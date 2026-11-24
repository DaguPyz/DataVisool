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

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await expect(page).toHaveURL(topic);
    await expect(article.getByRole('columnheader', {name: '版本', exact: true})).toBeVisible();
    await expect(article.getByRole('row', {name: /workbench-logo.*layout/})).toBeVisible();
    await expect(article.getByRole('row', {name: /workbench-account.*layout.*workbenchSidebar/})).toBeVisible();
    const versions = await page.evaluate(async () => {
        const runtimePath = '/src/bootstrap/startApplication.ts';
        const pluginsPath = '/src/bootstrap/appPlugins.ts';
        const [{startApplication}, {createAppPlugins}] = await Promise.all([
            import(/* @vite-ignore */ runtimePath),
            import(/* @vite-ignore */ pluginsPath),
        ]);
        const runtime = await startApplication();
        return createAppPlugins().map(({id, version}: {id: string; version: string}) => ({
            id, version, activeVersion: runtime.getPluginVersion(id),
        }));
    });
    expect(versions.length).toBeGreaterThan(0);
    for (const {id, version, activeVersion} of versions) {
        expect(activeVersion, id).toBe(version);
        const idCell = page.getByRole('cell', {name: id, exact: true}).and(page.locator('td:first-child'));
        const pluginRow = article.getByRole('row').filter({has: idCell});
        await expect(pluginRow.getByRole('cell').nth(1)).toHaveText(version);
    }
    await article.getByRole('link', {name: 'router', exact: true}).click();
    await expect(page).toHaveURL(topic + '/router');
    await expect(article.getByText('@datavisool/sdk/plugin/contracts/router', {exact: true})).toBeVisible();
    await expect(article.locator('pre code').filter({hasText: 'interface RouterService'})).toContainText('registerRoutes');

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await article.getByRole('link', {name: 'navigation', exact: true}).click();
    await expect(page).toHaveURL(topic + '/navigation');
    await expect(article.getByRole('row', {name: /依赖.*workbenchPages.*workbench-route/})).toBeVisible();
    await expect(article.locator('pre code').filter({hasText: 'interface WorkbenchPagesService'})).toContainText('getMenuEntries');

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await article.getByRole('link', {name: 'workbench-route', exact: true}).click();
    await expect(page).toHaveURL(topic + '/workbench-route');
    await expect(article.locator('pre code').filter({hasText: 'interface WorkbenchPagesService'})).toContainText('registerPage');

    await chapters.getByRole('link', {name: '插件开发', exact: true}).click();
    await article.getByRole('link', {name: 'home-layout', exact: true}).click();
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
