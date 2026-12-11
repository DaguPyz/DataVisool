/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';
import {switchLocale} from './fixtures/i18n';

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        const preference = 'datavisool-i18n-locale';
        if (!localStorage.getItem(preference)) localStorage.setItem(preference, 'zh-CN');
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({json: {code: 200, msg: '', data: null}}));
});

test('登录页与已打开的服务条款一起更新，刷新后保持英文', async ({page}) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', {name: '登录控制台'})).toBeVisible();
    const username = page.getByLabel('用户名');
    await username.fill('fixture-user');
    await page.getByRole('button', {name: '《服务条款》'}).click();
    await expect(page.getByRole('heading', {name: '1. 适用范围'})).toBeVisible();

    await switchLocale(page, 'en-US');
    await expect(page.getByRole('heading', {name: 'Sign in to the console'})).toBeVisible();
    await expect(page.getByLabel('Username')).toHaveValue('fixture-user');
    await expect(page.getByPlaceholder('Please enter password')).toBeVisible();
    await expect(page.getByRole('heading', {name: '1. Scope'})).toBeVisible();
    await expect(page.getByRole('heading', {name: '10. Contact'})).toBeAttached();
    await expect(page.getByRole('dialog').getByRole('link').first()).toHaveAttribute('href', 'mailto:dagupyz@gmail.com');
    await expect(page.locator('body')).not.toContainText(/[\p{Script=Han}]/u);

    await page.reload();
    await expect(page.getByRole('heading', {name: 'Sign in to the console'})).toBeVisible();
});

const resultRoutes = [
    ['/error', '页面暂时无法正常显示', 'This page cannot be displayed right now'],
    ['/noAuth', '没有权限访问此页面，请联系管理员申请权限。', 'You do not have permission to access this page. Contact an administrator to request access.'],
    ['/notFound', '找不到页面', 'Page not found'],
    ['/test', '找不到页面', 'Page not found'],
] as const;

for (const [pluginId, path, routeId, code] of [
    ['access-denied', '/noAuth', 'legacy:no-auth', '403'],
    ['not-found', '/notFound', 'legacy:not-found', '404'],
    ['not-found', '/unknown-result-page', 'legacy:fallback', '404'],
] as const) {
    test(`${pluginId} 单独注册 ${path} 并支持返回首页`, async ({page}) => {
        await page.route('**/src/index.tsx', route => route.abort());
        await page.goto(path);
        const matches = await page.evaluate(async pluginId => {
            const {createAppPlugins} = await import(/* @vite-ignore */ '/src/bootstrap/appPlugins.ts');
            const {createAppRuntime} = await import(/* @vite-ignore */ '/src/bootstrap/createAppRuntime.ts');
            const enabled = new Set(['router', 'error-ui', 'i18n', 'ui', pluginId]);
            const runtime = await createAppRuntime(createAppPlugins().filter(({id}: {id: string}) => enabled.has(id)));
            const router = runtime.get('router');
            router.registerRoutes([{id: 'fixture:home', path: '/home/console', render: () => '测试首页'}]);
            runtime.get('ui').mount(document.getElementById('root')!);
            return router.getLocation().matchedRouteIds;
        }, pluginId);

        expect(matches).toContain(routeId);
        await expect(page.locator('.datavisool-result-code')).toHaveText(code);
        await expect(page).toHaveURL(path);
        await page.getByRole('button', {name: '返回首页'}).click();
        await expect(page).toHaveURL('/home/console');
        await expect(page.getByText('测试首页', {exact: true})).toBeVisible();
    });
}

for (const [path, chinese, english] of resultRoutes) {
    test(`${path} 在当前路由原地切换语言`, async ({page}) => {
        await page.goto(path);
        await expect(page.getByText(chinese, {exact: true})).toBeVisible();
        const initialErrorId = path === '/error' ? await page.locator('.app-error-page-code strong').innerText() : undefined;
        await switchLocale(page, 'en-US');
        await expect(page.getByText(english, {exact: true})).toBeVisible();
        await expect(page.getByRole('button', {name: 'Back to home'})).toBeVisible();
        await expect(page.locator('body')).not.toContainText(/[\p{Script=Han}]/u);
        if (initialErrorId) await expect(page.locator('.app-error-page-code strong')).toHaveText(initialErrorId);
        await switchLocale(page, 'zh-CN');
        await expect(page.getByText(chinese, {exact: true})).toBeVisible();
        await expect(page).toHaveURL(path);
    });
}

test('发布密码弹窗保持打开并保留已输入的口令', async ({page}) => {
    await page.route('**/api/release/getReleaseInfo/i18n-release', route => route.fulfill({
        json: {code: 200, msg: '', data: {encrypt: true}},
    }));
    await page.goto(`/release/${Buffer.from('i18n-release').toString('base64')}`);
    await expect(page.getByText('密码校验', {exact: true})).toBeVisible();
    await page.getByPlaceholder('请修输入密码').fill('draft-password');

    await switchLocale(page, 'en-US');
    await expect(page.getByText('Password verification', {exact: true})).toBeVisible();
    const input = page.getByPlaceholder('Please enter password');
    await expect(input).toHaveValue('draft-password');
    await expect(page.getByRole('button', {name: 'Confirm', exact: true})).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/[\p{Script=Han}]/u);

    await switchLocale(page, 'zh-CN');
    await expect(page.getByPlaceholder('请修输入密码')).toHaveValue('draft-password');
});

test('发布接口错误提示在显示期间随语言切换', async ({page}) => {
    await page.route('**/api/release/getReleaseInfo/404', route => route.fulfill({
        json: {code: 10004, msg: '资源不存在', data: null},
    }));
    await page.goto(`/release/${Buffer.from('404').toString('base64')}`);
    await expect(page.getByText('资源不存在', {exact: true})).toBeVisible();
    await switchLocale(page, 'en-US');
    await expect(page.getByText('Resource not found', {exact: true})).toBeVisible();
});

test('预览加载提示响应语言切换', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
        id: 'preview-fixture', name: 'Test User', username: 'tester', token: 'fixture-token', roles: ['ROLE_USER'],
    })));
    let finishRequest!: () => void;
    const requestGate = new Promise<void>(resolve => { finishRequest = resolve; });
    await page.route('**/api/project/getProjectData/i18n-preview', async route => {
        await requestGate;
        const id = 'fixture-text';
        const project = {
            canvasManager: {width: 800, height: 600, adaptationType: 'none'},
            layerManager: {
                layerHeader: id, layerTail: id,
                layerConfigs: {[id]: {id, type: 'BaseText', name: '自定义文字', x: 0, y: 0, width: 250, height: 80, order: 1}},
                elemConfigs: {[id]: {
                    base: {id, type: 'BaseText', name: '自定义文字'},
                    style: {fontSize: 20, lineHeight: 1},
                    data: {sourceType: 'static', value: '自定义预览内容'},
                }},
            },
        };
        await route.fulfill({json: {code: 200, msg: '', data: {
            id: 'i18n-preview', name: '自定义预览名称', dataJson: JSON.stringify(project),
        }}});
    });
    const requested = page.waitForRequest('**/api/project/getProjectData/i18n-preview');
    try {
        await page.goto('/preview?id=i18n-preview');
        await requested;
        await expect(page.getByRole('status')).toContainText('加载中');
        await switchLocale(page, 'en-US');
        await expect(page.getByRole('status')).toContainText('Loading');
    } finally {
        finishRequest();
    }
    await expect(page).toHaveTitle('自定义预览名称');
    await expect(page.locator('.datavisool-project-view .base-text-component')).toHaveText('自定义预览内容');
});

test('已打开的更新提醒保持状态并响应语言切换', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
        id: 'update-fixture', name: 'Test User', username: 'tester', token: 'fixture-token', roles: ['ROLE_SYSTEM_ADMIN'],
    })));
    await page.route('**/api/webUpdate/check?*', route => route.fulfill({
        json: {code: 200, msg: '', data: {needUpgrade: true, latestVersion: '2099.1.0'}},
    }));
    await page.goto('/home/setting');
    await expect(page.getByRole('heading', {name: '发现新版本'})).toBeVisible();
    await switchLocale(page, 'en-US');
    await expect(page.getByRole('heading', {name: 'New version found'})).toBeVisible();
    await expect(page.getByText('2099.1.0', {exact: true})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Skip this version'})).toBeVisible();
    await switchLocale(page, 'zh-CN');
    await expect(page.getByRole('heading', {name: '发现新版本'})).toBeVisible();
});
