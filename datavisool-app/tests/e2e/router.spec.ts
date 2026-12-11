/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import type {RouteDefinition} from '@datavisool/sdk/plugin/contracts/router';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {LayoutDiagnostic, LayoutSelectionReason} from '@datavisool/sdk/plugin/contracts/layout';

async function serveFixture(page: Page) {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'fixture-user', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({
        json: {code: 200, msg: '', data: {records: [], total: 0}},
    }));
    await page.route(url => url.pathname === '/src/index.tsx', async route => {
        const url = new URL('/tests/e2e/fixtures/router-host.tsx', route.request().url());
        const response = await route.fetch({url: url.href});
        await route.fulfill({response});
    });
}

test('替换布局提供者后，原有菜单和第三方页面键仍可用', async ({page}, testInfo) => {
    await serveFixture(page);
    await page.goto('/home/reports/42');
    await expect(page.locator('.home-left').getByRole('menuitem', {name: '控制台', exact: true})).toBeVisible();
    await expect(page.locator('.home-content').getByRole('heading', {name: 'Report 42'})).toBeVisible();
    await page.reload();
    await expect(page.locator('.home-content').getByRole('heading', {name: 'Report 42'})).toBeVisible();
    const classicHighlight = page.locator('.home-primary-menu .datavisool-menu-active-indicator.is-visible');
    const highlightColor = await classicHighlight.evaluate(indicator => getComputedStyle(indicator).backgroundColor);
    expect(highlightColor).not.toBe('rgba(0, 0, 0, 0)');

    await page.goto('/home/reports/42?layout=alternate');
    const alternateLayout = page.getByRole('main', {name: 'Alternate layout'});
    const alternateNavigation = page.getByRole('region', {name: 'Alternate navigation'});
    const alternateHighlight = alternateNavigation.locator('.datavisool-menu-active-indicator.is-visible');
    const consoleMenu = alternateNavigation.getByRole('menuitem', {name: '控制台', exact: true});
    await expect(consoleMenu).toBeVisible();
    await expect(alternateHighlight).toHaveCSS('background-color', highlightColor);
    await expect(page.locator('header').getByRole('img', {name: '品牌主图'})).toBeVisible();
    await expect(page.locator('header').getByRole('button', {name: '账号菜单'})).toBeVisible();
    await expect(alternateLayout.getByRole('heading', {name: 'Report 42'})).toBeVisible();
    await page.reload();
    await expect(alternateLayout.getByRole('heading', {name: 'Report 42'})).toBeVisible();

    await consoleMenu.click();
    await expect(page).toHaveURL('/home/console');
    await expect(alternateLayout.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
    await expect(consoleMenu).toHaveAttribute('aria-current', 'page');
    await expect.poll(async () => {
        const [item, highlight] = await Promise.all([consoleMenu.boundingBox(), alternateHighlight.boundingBox()]);
        return item && highlight ? Math.abs(item.y - highlight.y) : Infinity;
    }).toBeLessThanOrEqual(1);
    await alternateNavigation.screenshot({path: testInfo.outputPath('alternate-layout-navigation.png'), animations: 'disabled'});
});

async function readLayoutDiagnostics(page: Page) {
    return page.evaluate(() => (
        window as Window & {readLayoutDiagnostics(): readonly LayoutDiagnostic[]}
    ).readLayoutDiagnostics());
}

const layoutCases: readonly [string, string, LayoutSelectionReason, readonly LayoutDiagnostic['code'][]][] = [
    ['unknown', 'workbench.top', 'priority', ['unavailable-config']],
    ['duplicate', 'workbench.classic', 'fallback-empty', ['duplicate-layout', 'unavailable-config']],
    ['tie', 'workbench.classic', 'fallback-tie', ['priority-tie']],
    ['rejected', 'workbench.top', 'priority', ['initialization-failed']],
    ['unavailable', 'workbench.classic', 'fallback-empty', ['reserved-layout', 'initialization-failed']],
    ['classic', 'workbench.classic', 'configured', []],
];

for (const [scenario, layoutId, reason, warnings] of layoutCases) {
    test(`布局准备后仍可挂载页面（${scenario}）`, async ({page}) => {
        await serveFixture(page);
        const run = async (reverse: boolean) => {
            await page.goto('/home/reports/42?layout=' + scenario + (reverse ? '&reverse' : ''));
            const layout = layoutId === 'workbench.classic'
                ? page.locator('.home-content')
                : page.getByRole('main', {name: 'Alternate layout'});
            await expect(layout.getByRole('heading', {name: 'Report 42'})).toBeVisible();
            return (await readLayoutDiagnostics(page)).filter(item => item.sceneId === 'workbench');
        };
        const diagnostics = await run(false);
        expect(diagnostics.map(item => item.code)).toEqual([...warnings, 'selected']);
        expect(diagnostics.at(-1)).toMatchObject({sceneId: 'workbench', candidate: {layoutId}, reason});
        if (scenario === 'tie' || scenario === 'duplicate') expect(await run(true)).toEqual(diagnostics);
    });
}

test('单值区域冲突时收起品牌区并直接显示业务路由', async ({page}) => {
    await serveFixture(page);
    await page.goto('/home/reports/42?layout=conflict');
    const layout = page.getByRole('main', {name: 'Alternate layout'});
    await expect(layout.getByRole('heading', {name: 'Report 42'})).toBeVisible();
    await expect(page.getByText('Conflicting content')).toHaveCount(0);
    await expect(page.getByText('Conflicting logo')).toHaveCount(0);
    await expect(page.locator('header').getByRole('img', {name: '品牌主图'})).toHaveCount(0);
    expect((await readLayoutDiagnostics(page)).filter(item => item.code === 'region').map(item => item.issue)).toEqual([
        {code: 'region-conflict', region: 'logo', contributionIds: ['fixture-logo', 'workbench-logo']},
        {code: 'region-conflict', region: 'content', contributionIds: ['fixture-content', 'workbench-content']},
    ]);
});

test('替换导航提供者后仍接收原有菜单和第三方菜单', async ({page}, testInfo) => {
    await serveFixture(page);
    await page.goto('/home/reports/42?navigation=alternate');
    const sidebar = page.locator('.home-left');
    const menus = sidebar.getByRole('navigation', {name: 'Alternate menu'});
    const toggle = sidebar.getByRole('button', {name: /^(收起|展开)侧栏$/});
    await expect(sidebar.getByRole('img', {name: '品牌主图'})).toBeVisible();
    await expect(sidebar.getByRole('button', {name: '账号菜单'})).toBeVisible();
    await expect(menus.getByRole('button', {name: 'Reports'})).toHaveAttribute('aria-current', 'page');
    await expect(menus.getByRole('button', {name: '用户管理'})).toHaveCount(0);
    await expect(page.getByRole('heading', {name: 'Report 42'})).toBeVisible();
    await expect(toggle).toHaveCount(0);

    const consoleMenu = menus.getByRole('button', {name: '控制台', exact: true});
    await page.setViewportSize({width: 390, height: 900});
    await expect(sidebar).toHaveCSS('width', '195px');
    await expect(sidebar.getByRole('img', {name: '品牌主图'})).toBeVisible();
    await consoleMenu.click();
    await expect(page).toHaveURL('/home/console');
    await expect(consoleMenu).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
    await sidebar.screenshot({path: testInfo.outputPath('alternate-navigation-390.png'), animations: 'disabled'});
});

test('导航服务和浏览器后退都会发布已匹配的路由', async ({page}) => {
    await serveFixture(page);
    await page.goto('/home/reports');
    await page.getByRole('button', {name: 'Open report'}).click();
    await expect(page).toHaveURL('/home/reports/7%2F2?range=week#summary');
    await expect(page.getByRole('heading', {name: 'Report 7/2'})).toBeVisible();
    const events = page.locator('#route-events');
    await expect(events).toHaveText('/home/reports/7%2F2?range=week#summary app:home-page');

    await page.goBack();
    await expect(page).toHaveURL('/home/reports');
    await expect(page.getByRole('heading', {name: 'Report 7/2'})).toHaveCount(0);
    await expect(events).toHaveText('/home/reports app:home-page');
    await page.goForward();
    await expect(page.getByRole('heading', {name: 'Report 7/2'})).toBeVisible();
    await expect(page.getByRole('menuitem', {name: 'Reports'})).toHaveAttribute('aria-current', 'page');
});

test('路由组装拒绝重复 ID、冲突路径、缺失父级和循环', async ({page}) => {
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.goto('/login');

    const errors = await page.evaluate(async () => {
        const modules = [
            '/src/bootstrap/createAppRuntime.ts',
            '/src/plugins/error-ui/errorUiPlugin.ts',
            '/src/plugins/router/routerPlugin.tsx',
        ];
        const [{createAppRuntime}, {createErrorUiPlugin}, {createRouterPlugin}] =
            await Promise.all(modules.map(path => import(/* @vite-ignore */ path)));

        const route = (id: string, path: string, parentId?: string): RouteDefinition => ({id, path, parentId, render: () => null});
        const cases = [
            {routes: [route('same', '/first'), route('same', '/second')]},
            {routes: [route('first', '/reports/:id'), route('second', '/Reports/:name')]},
            {routes: [route('detail', 'detail', 'missing')]},
            {routes: [route('first', 'one', 'second'), route('second', 'two', 'first')]},
            {routes: [route('fallback', '/*')], requiredPaths: ['/missing']},
        ];
        const failures: string[] = [];
        for (const {routes, requiredPaths} of cases) {
            const contributor: Plugin = {
                id: 'fixture-routes',
                version: '0.1.0',
                requires: ['router'],
                provides: [],
                activate(context) {
                    const registration = context.router.registerRoutes(routes, requiredPaths);
                    context.onStop(registration);
                    context.onDispose(registration.dispose);
                },
            };
            const runtime = await createAppRuntime([contributor, createRouterPlugin({homePath: '/'}), createErrorUiPlugin()]);
            try {
                runtime.get('router').createView();
            } catch (error) {
                failures.push(String(error));
            } finally {
                await runtime.stop();
            }
        }
        return failures;
    });

    expect(errors).toHaveLength(5);
    expect(errors[0]).toContain("Duplicate route ID 'same'");
    expect(errors[1]).toContain("Conflicting path '/Reports/:name'");
    expect(errors[2]).toContain("missing parent route 'missing'");
    expect(errors[3]).toContain('parent cycle');
    expect(errors[4]).toContain("Required route '/missing' is not registered");
});
