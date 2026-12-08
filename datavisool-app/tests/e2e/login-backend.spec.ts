/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test, type Page, type Response} from '@playwright/test';
import {login} from './editor-dock/support';

const username = process.env.DATAVISOOL_E2E_USERNAME;
const password = process.env.DATAVISOOL_E2E_PASSWORD;
const backend = process.env.DATAVISOOL_SERVER_DEV_TARGET;
const logoutEndpoint = '/api/authenticate/logout';
test.use({trace: 'off', screenshot: 'off', video: 'off'});

function accountMenu(page: Page) {
    return page.getByRole('button', {name: '账号菜单', exact: true});
}

function logoutAction(page: Page) {
    return page.getByRole('menuitem', {name: '退出登录', exact: true});
}

async function logoutThroughMenu(page: Page) {
    const menu = accountMenu(page);
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await logoutAction(page).click();
}

test.describe('登录真实后端', () => {
    test.skip(!username || !password || !backend, '需要提供测试后端和测试账号环境变量');

    test.beforeEach(async ({page}) => {
        await page.addInitScript(() => localStorage.setItem('datavisool-i18n-locale', 'zh-CN'));
    });

    test('错误密码被拒绝且不建立登录状态', async ({page}) => {
        await page.goto('/login');
        await page.getByLabel('用户名').fill(username!);
        await page.getByLabel('密码').fill('invalid-test-password');
        const response = page.waitForResponse((value) => new URL(value.url()).pathname === '/api/authenticate/login');
        await page.getByRole('button', {name: '登录', exact: true}).click();
        const result = await (await response).json();
        expect(result.code).not.toBe(200);
        await expect(page).toHaveURL(/\/login$/);
        expect(await page.evaluate(() => localStorage.getItem('DATAVISOOL_USER_INFO'))).toBeNull();
        await expect(page.getByRole('alert')).toBeVisible();
    });

    test('正确账号登录、刷新保持登录并通过后端鉴权，退出清除登录状态', async ({page}) => {
        const unauthorized = await page.request.post('/api/project/pageList', {data: {current: 1, size: 1}});
        expect((await unauthorized.json()).code).toBe(10002);
        const invalid = await page.request.post('/api/project/pageList', {
            headers: {Authorization: 'Bearer invalid-test-token'}, data: {current: 1, size: 1},
        });
        expect((await invalid.json()).code).toBe(10002);
        await page.goto('/login');
        await page.getByLabel('用户名').fill(username!);
        await page.getByLabel('密码').fill(password!);
        const responsePromise = page.waitForResponse((value) => new URL(value.url()).pathname === '/api/authenticate/login');
        await page.getByRole('button', {name: '登录', exact: true}).click();
        const response = await responsePromise;
        const submitted = response.request().postDataJSON();
        expect(submitted.username).toBe(username);
        expect(typeof submitted.password.encryptedData).toBe('string');
        expect(typeof submitted.password.encryptedAesKey).toBe('string');
        expect(typeof submitted.password.iv).toBe('string');
        expect((await response.json()).code).toBe(200);
        await expect(page).toHaveURL(/\/home\/console$/);
        await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
        await page.reload();
        await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
        const authResult = await page.evaluate(async () => {
            const user = JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO') || '{}');
            if (!user.token) return null;
            const result = await fetch('/api/project/pageList', {
                method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${user.token}`},
                body: JSON.stringify({current: 1, size: 1}),
            });
            return (await result.json()).code;
        });
        expect(authResult).toBe(200);
        await logoutThroughMenu(page);
        await expect(page).toHaveURL(/\/login$/);
        expect(await page.evaluate(() => localStorage.getItem('DATAVISOOL_USER_INFO'))).toBeNull();
    });

    test('退出后旧令牌不能再访问受保护接口', async ({page}) => {
        await page.goto('/login');
        await page.getByLabel('用户名').fill(username!);
        await page.getByLabel('密码').fill(password!);
        await page.getByRole('button', {name: '登录', exact: true}).click();
        await expect(page).toHaveURL(/\/home\/console$/);
        const token = await page.evaluate(() => JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO') || '{}').token as string);
        expect(Boolean(token)).toBe(true);
        await logoutThroughMenu(page);
        await expect(page).toHaveURL(/\/login$/);
        const response = await page.request.post('/api/project/pageList', {
            headers: {Authorization: `Bearer ${token}`}, data: {current: 1, size: 1},
        });
        expect((await response.json()).code).toBe(10002);
        const repeated = await page.request.post(logoutEndpoint, {
            headers: {Authorization: `Bearer ${token}`},
        });
        expect((await repeated.json()).code).toBe(200);
    });

    test('同一账号的其他登录不受退出影响', async ({browser, baseURL}) => {
        const contexts = await Promise.all([browser.newContext({baseURL}), browser.newContext({baseURL})]);
        try {
            const pages = await Promise.all(contexts.map((context) => context.newPage()));
            await Promise.all(pages.map(async (page) => {
                await page.addInitScript(() => localStorage.setItem('datavisool-i18n-locale', 'zh-CN'));
                await page.goto('/login');
                await page.getByLabel('用户名').fill(username!);
                await page.getByLabel('密码').fill(password!);
                await page.getByRole('button', {name: '登录', exact: true}).click();
                await expect(page).toHaveURL(/\/home\/console$/);
            }));
            const tokens = await Promise.all(pages.map((page) => page.evaluate(
                () => JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO') || '{}').token as string,
            )));
            expect(tokens[0]).not.toBe(tokens[1]);
            await logoutThroughMenu(pages[0]);
            await expect(pages[0]).toHaveURL(/\/login$/);
            for (const [index, token] of tokens.entries()) {
                const result = await pages[index].request.post('/api/project/pageList', {
                    headers: {Authorization: `Bearer ${token}`}, data: {current: 1, size: 1},
                });
                expect((await result.json()).code).toBe(index === 0 ? 10002 : 200);
            }
        } finally {
            await Promise.all(contexts.map((context) => context.close()));
        }
    });

    test('悬停打开账号菜单后首次点击保留菜单，再点击收起，键盘仍可打开和关闭', async ({page}) => {
        await login(page);
        const menu = accountMenu(page);
        const logout = logoutAction(page);
        await menu.hover();
        await expect(menu).toHaveAttribute('aria-expanded', 'true');
        await expect(logout).toBeVisible();

        await menu.click();
        await expect(menu).toHaveAttribute('aria-expanded', 'true');
        await expect(logout).toBeVisible();
        await menu.click();
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        await expect(logout).toHaveCount(0);

        await menu.press('Enter');
        await expect(logout).toBeVisible();
        await menu.press('Enter');
        await expect(logout).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
    });

    test('同一浏览器的另一标签页共享退出状态，刷新后项目请求被拒绝', async ({page, context}) => {
        await login(page);
        const second = await context.newPage();
        const projectList = (response: Response) => new URL(response.url()).pathname === '/api/project/pageList';
        const [before] = await Promise.all([second.waitForResponse(projectList), second.goto('/home/console')]);
        expect((await before.json()).code).toBe(200);
        await expect(second.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();

        await logoutThroughMenu(page);
        await expect(page).toHaveURL(/\/login$/);
        await expect.poll(() => second.evaluate(() => localStorage.getItem('DATAVISOOL_USER_INFO') === null)).toBe(true);
        const [after] = await Promise.all([second.waitForResponse(projectList), second.reload()]);
        expect(Boolean(after.request().headers().authorization)).toBe(false);
        expect((await after.json()).code).toBe(10002);
    });

    test('退出请求未完成时再次点击只发送一次退出请求', async ({page}) => {
        await login(page);
        let finishLogout!: () => void;
        const pending = new Promise<void>(resolve => { finishLogout = resolve; });
        let logoutRequests = 0;
        await page.route(`**${logoutEndpoint}`, async route => {
            logoutRequests++;
            await pending;
            await route.continue();
        });

        try {
            await Promise.all([page.waitForRequest(request => new URL(request.url()).pathname === logoutEndpoint), logoutThroughMenu(page)]);
            await logoutThroughMenu(page);
            await expect(page).toHaveURL(/\/home\/console$/);
        } finally {
            finishLogout();
        }
        await expect(page).toHaveURL(/\/login$/);
        expect(logoutRequests).toBe(1);
    });

    test('退出请求失败时保留有效会话，重试可真正退出', async ({page}) => {
        const headers = await login(page);
        const logoutUrl = `**${logoutEndpoint}`;
        await page.route(logoutUrl, (route) => route.fulfill({
            status: 503, contentType: 'application/json', body: JSON.stringify({code: 503, msg: '退出失败，请重试'}),
        }));
        const [response] = await Promise.all([
            page.waitForResponse(value => new URL(value.url()).pathname === logoutEndpoint),
            logoutThroughMenu(page),
        ]);
        expect(response.status()).toBe(503);
        await expect(page.getByRole('alert')).toBeVisible();
        await expect(page).toHaveURL(/\/home\/console$/);
        expect(await page.evaluate(() => Boolean(localStorage.getItem('DATAVISOOL_USER_INFO')))).toBe(true);
        const beforeRetry = await page.request.post('/api/project/pageList', {headers, data: {current: 1, size: 1}});
        expect((await beforeRetry.json()).code).toBe(200);

        await page.unroute(logoutUrl);
        await logoutThroughMenu(page);
        await expect(page).toHaveURL(/\/login$/);
        const afterRetry = await page.request.post('/api/project/pageList', {headers, data: {current: 1, size: 1}});
        expect((await afterRetry.json()).code).toBe(10002);
    });
});
