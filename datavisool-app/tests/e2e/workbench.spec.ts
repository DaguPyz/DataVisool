/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test, type Page} from '@playwright/test';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {RoleType, SessionService} from '@datavisool/sdk/plugin/contracts/session';

const logoutEndpoint = '/api/authenticate/logout';
const updateEndpoint = '/api/webUpdate/check';

async function prepareWorkbench(page: Page, role = 'ROLE_USER') {
    await page.addInitScript(role => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'fixture-user', username: 'tester', name: 'Test User', token: 'fixture-token', roles: [role],
        }));
    }, role);
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({
        json: {code: 200, msg: '', data: {records: [], total: 0}},
    }));
}

test('全局消息由内核提供，在根层显示并在停用时清理', async ({page}) => {
    await prepareWorkbench(page);
    await page.goto('/home/console');
    await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
    const version = await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const runtime = await startApplication();
        const messages: GlobalMessageService = runtime.get('globalMessage');
        messages.open({key: 'loading-fixture', type: 'loading', content: '正在加载测试数据'});
        return runtime.getPluginVersion('global-message');
    });
    expect(version).toBe('0.1.0');
    const loading = page.getByRole('status').filter({hasText: '正在加载测试数据'});
    await expect(loading).toHaveCount(1);
    await page.getByRole('menuitem', {name: 'AI模型管理', exact: true}).click();
    await expect(page).toHaveURL('/home/aiModel');
    await expect(loading).toHaveCount(1);

    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const runtime = await startApplication();
        const messages: GlobalMessageService = runtime.get('globalMessage');
        messages.destroy('loading-fixture');
        messages.open({
            content: '应用停用时清理的消息',
            duration: 0,
            onClose: () => { document.documentElement.dataset.messageClosed = 'true'; },
        });
    });
    const pending = page.getByRole('status').filter({hasText: '应用停用时清理的消息'});
    await expect(loading).toHaveCount(0);
    await expect(pending).toHaveCount(1);
    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        await (await startApplication()).stop();
    });
    await expect(pending).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-message-closed', 'true');
});

test('全局弹框服务在根层显示一次并在应用停用时清理', async ({page}) => {
    await prepareWorkbench(page);
    await page.goto('/home/console');
    await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const runtime = await startApplication();
        runtime.get('globalModal').confirm({
            title: '弹框生命周期检查',
            onOk: () => false,
            afterClose: () => { document.documentElement.dataset.modalClosed = 'true'; },
        });
    });
    const modal = page.getByRole('dialog', {name: '弹框生命周期检查'});
    await expect(modal).toHaveCount(1);
    await modal.getByRole('button', {name: '确定', exact: true}).click();
    await expect(modal).toBeVisible();

    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        await (await startApplication()).stop();
    });
    await expect(modal).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-modal-closed', 'true');
});

test('工作台默认打开控制台并按角色显示登记的菜单', async ({page}) => {
    await prepareWorkbench(page);
    await page.goto('/home');
    await expect(page).toHaveURL('/home/console');
    await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
    const navigation = page.locator('.home-left');
    await expect(navigation).toHaveCSS('width', '240px');
    await expect(navigation.getByRole('img', {name: '品牌主图'})).toBeVisible();
    await expect(page.getByRole('menuitem', {name: '用户管理'})).toHaveCount(0);
    await page.getByRole('menuitem', {name: 'AI模型管理', exact: true}).click();
    await expect(page).toHaveURL('/home/aiModel');

    await page.setViewportSize({width: 700, height: 900});
    await expect(navigation).toHaveCSS('width', '64px');
    await expect(navigation.getByRole('img', {name: '品牌LOGO'})).toBeVisible();
    await expect(navigation.getByRole('button', {name: '账号菜单'})).toBeVisible();
});

test('宽屏侧栏可手动收起为图标菜单并展开', async ({page}, testInfo) => {
    await page.setViewportSize({width: 1024, height: 925});
    await page.emulateMedia({reducedMotion: 'reduce'});
    await prepareWorkbench(page, 'ROLE_SYSTEM_ADMIN');
    await page.goto('/home/server');

    const sidebar = page.locator('.home-left');
    const toggle = sidebar.getByRole('button', {name: /^(收起|展开)侧栏$/});
    const indicator = sidebar.locator('.datavisool-menu-active-indicator');
    const projects = sidebar.getByRole('menuitem', {name: '项目列表', exact: true});
    await expect(sidebar).toHaveCSS('width', '240px');
    await expect(toggle).toHaveAccessibleName('收起侧栏');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(projects).toHaveAttribute('aria-current', 'page');
    await page.screenshot({path: testInfo.outputPath('sidebar-expanded.png'), animations: 'disabled'});

    await toggle.click();
    await expect(toggle).toHaveAccessibleName('展开侧栏');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(sidebar).toHaveCSS('width', '64px');
    const compactLogo = sidebar.getByRole('img', {name: '品牌LOGO'});
    await expect.poll(() => compactLogo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(projects).toHaveAttribute('title', '项目列表');
    await expect(projects.locator('.datavisool-menu-item-label')).toHaveCSS('width', '1px');
    await expect(indicator).toHaveCSS('width', `${(await projects.boundingBox())!.width}px`);
    await page.screenshot({path: testInfo.outputPath('sidebar-compact.png'), animations: 'disabled'});

    await sidebar.getByRole('menuitem', {name: '数据源管理', exact: true}).click();
    const api = sidebar.getByRole('menuitem', {name: 'API管理', exact: true});
    await expect(api).toHaveCSS('padding-left', '0px');
    await api.click();
    await expect(page).toHaveURL('/home/api');
    await expect(api).toHaveAttribute('aria-current', 'page');
    await expect(sidebar).toHaveCSS('width', '64px');

    await toggle.press('Enter');
    await expect(toggle).toHaveAccessibleName('收起侧栏');
    await expect(toggle).toBeFocused();
    await expect(sidebar).toHaveCSS('width', '240px');
    await expect(sidebar.getByRole('img', {name: '品牌主图'})).toBeVisible();
    await expect(api).toHaveAttribute('aria-current', 'page');
    await expect(indicator).toHaveCSS('width', `${(await api.boundingBox())!.width}px`);

    await page.setViewportSize({width: 700, height: 900});
    await expect(sidebar).toHaveCSS('width', '64px');
    await expect(toggle).toHaveCount(0);
});

test('导航在直达、历史切换和角色变化后同步菜单状态', async ({page}) => {
    await prepareWorkbench(page);
    await page.goto('/home/api');
    const menu = page.locator('.home-primary-menu');
    const group = menu.getByRole('menuitem', {name: '数据源管理', exact: true});
    const api = menu.getByRole('menuitem', {name: 'API管理', exact: true});
    const ai = menu.getByRole('menuitem', {name: 'AI模型管理', exact: true});
    await expect(group).toHaveAttribute('aria-expanded', 'true');
    await expect(api).toHaveAttribute('aria-current', 'page');

    await ai.click();
    await expect(page).toHaveURL('/home/aiModel');
    await expect(ai).toHaveAttribute('aria-current', 'page');
    await page.goBack();
    await expect(group).toHaveAttribute('aria-expanded', 'true');
    await expect(api).toHaveAttribute('aria-current', 'page');
    await page.goForward();
    await expect(ai).toHaveAttribute('aria-current', 'page');

    const setRole = (role: string) => page.evaluate(async role => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const session: SessionService = (await startApplication()).get('session');
        session.setUserInfo({...session.getUserInfo()!, roles: [role as RoleType]});
    }, role);
    const users = menu.getByRole('menuitem', {name: '用户管理', exact: true});
    await setRole('ROLE_ADMIN');
    await expect(users).toHaveCount(0);
    await expect(ai).toBeVisible();
    await setRole('ROLE_SYSTEM_ADMIN');
    await expect(users).toBeVisible();
    await setRole('ROLE_USER');
    await expect(users).toHaveCount(0);
});

test('旧账号设置地址和账号菜单都打开设置页', async ({page}) => {
    await prepareWorkbench(page);
    await page.goto('/home/userInfo?source=bookmark#account');
    await expect(page).toHaveURL('/home/setting?source=bookmark#account');
    await page.reload();
    await expect(page.getByText('当前登录账号信息', {exact: true})).toBeVisible();

    await page.goto('/home/console');
    await page.getByRole('button', {name: '账号菜单'}).click();
    await page.getByText('账号设置', {exact: true}).click();
    await expect(page).toHaveURL('/home/setting');
});

test('单独停用 Logo 插件后仍可通过账号菜单打开设置', async ({page}) => {
    await prepareWorkbench(page);
    await page.goto('/home/console');
    const logo = page.locator('.home-left').getByRole('img', {name: '品牌主图'});
    await expect(logo).toBeVisible();

    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        await (await startApplication()).stopPlugin('workbench-logo');
    });

    await expect(logo).toHaveCount(0);
    await page.getByRole('button', {name: '账号菜单'}).click();
    await page.getByText('账号设置', {exact: true}).click();
    await expect(page).toHaveURL('/home/setting');
});

test('未登记的工作台页面键和多余的详情参数显示 404', async ({page}) => {
    await prepareWorkbench(page);
    for (const path of ['/home/unknown-page', '/home/setting/unused']) {
        await page.goto(path);
        await expect(page.getByText('找不到页面', {exact: true})).toBeVisible();
        await expect(page).toHaveURL(path);
    }
    await page.getByRole('button', {name: '返回首页'}).click();
    await expect(page).toHaveURL('/home/console');
});

test('退出失败保留会话，重试成功后返回登录入口', async ({page}) => {
    await prepareWorkbench(page);
    let fail = true;
    await page.route(url => url.pathname === logoutEndpoint, route => {
        expect(route.request().headers().authorization).toBe('Bearer fixture-token');
        return route.fulfill({status: fail ? 503 : 200, json: {code: fail ? 503 : 200, msg: ''}});
    });
    await page.goto('/home/console');
    const logOut = async () => {
        await page.getByRole('button', {name: '账号菜单'}).click();
        await page.getByText('退出登录', {exact: true}).click();
    };

    await logOut();
    await expect(page.getByText('退出失败，请重试', {exact: true})).toBeVisible();
    await expect(page).toHaveURL('/home/console');
    expect(await page.evaluate(() => localStorage.getItem('DATAVISOOL_USER_INFO'))).toContain('fixture-token');

    fail = false;
    await logOut();
    await expect(page).toHaveURL('/login');
    expect(await page.evaluate(() => localStorage.getItem('DATAVISOOL_USER_INFO'))).toBeNull();
});

test('应用停用时取消升级检查和待执行的切页', async ({page}) => {
    await prepareWorkbench(page, 'ROLE_SYSTEM_ADMIN');
    await page.route(url => url.pathname === updateEndpoint, () => {});
    const sent = page.waitForRequest(request => new URL(request.url()).pathname === updateEndpoint);
    await page.goto('/home/console');
    await expect(page.getByRole('menuitem', {name: '用户管理'})).toBeVisible();
    const updateRequest = await sent;
    const failed = page.waitForEvent('requestfailed', {predicate: request => request === updateRequest});

    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const runtime = await startApplication();
        const modelMenu = [...document.querySelectorAll<HTMLButtonElement>('.home-primary-menu button')]
            .find(button => button.textContent?.trim() === 'AI模型管理');
        if (!modelMenu) throw new Error('未找到待跳转的菜单');
        modelMenu.click();
        await runtime.stop();
    });

    expect((await failed).failure()?.errorText).toBe('net::ERR_ABORTED');
    await expect(page.locator('.datavisool-home')).toHaveCount(0);
    await expect(page).toHaveURL('/home/console');
});

test('快速点击菜单时只执行最后一次切页', async ({page}) => {
    await prepareWorkbench(page);
    await page.goto('/home/console');
    const menu = page.locator('.home-primary-menu');
    const model = menu.getByRole('menuitem', {name: 'AI模型管理', exact: true});
    const project = menu.getByRole('menuitem', {name: '项目列表', exact: true});
    await expect(model).toBeVisible();
    await expect(project).toBeVisible();
    await menu.evaluate(element => {
        const buttons = [...element.querySelectorAll('button')];
        for (const label of ['AI模型管理', '项目列表']) {
            buttons.find(button => button.textContent?.trim() === label)!.click();
        }
    });
    await expect(page).toHaveURL('/home/server');
    await expect(project).toHaveAttribute('aria-current', 'page');
    await expect(model).not.toHaveAttribute('aria-current', 'page');
    await page.goBack();
    await expect(page).toHaveURL('/home/console');
});

test('设置更新品牌图片后，经典布局同步刷新宽屏主图和窄屏图标', async ({page}) => {
    await prepareWorkbench(page, 'ROLE_SYSTEM_ADMIN');
    const image = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    await page.route('**/static/logo/**', route => route.fulfill({body: image, contentType: 'image/gif'}));
    await page.route('**/api/config/update*Logo', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.goto('/home/setting');
    await page.getByText('品牌', {exact: true}).click();
    const sidebar = page.locator('.home-left');

    for (const [label, imgPath, width] of [
        ['品牌主图', '/static/logo/main-logo.png', 1280],
        ['品牌LOGO', '/static/logo/logo.png', 700],
    ] as const) {
        await page.setViewportSize({width, height: 900});
        const brand = sidebar.getByRole('img', {name: label});
        await expect(brand).toHaveAttribute('src', imgPath);
        const chooser = page.waitForEvent('filechooser');
        await page.getByRole('button', {name: new RegExp(label)}).click();
        await (await chooser).setFiles({name: 'brand.gif', mimeType: 'image/gif', buffer: image});
        await expect(brand).toHaveAttribute('src', /\?\d+$/);
        await expect.poll(() => brand.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
});

test('工作台只为系统管理员检查版本，并支持联系售后和跳过', async ({page}) => {
    await prepareWorkbench(page);
    const checks: string[] = [];
    let skipAttempts = 0;
    await page.route(url => url.pathname === updateEndpoint, route => {
        checks.push(route.request().headers().authorization);
        expect(new URL(route.request().url()).searchParams.get('currentVersion')).toBeTruthy();
        return route.fulfill({json: {code: 200, msg: '', data: {needUpgrade: true, latestVersion: '2099.1.0'}}});
    });
    await page.route('**/api/webUpdate/skip', route => {
        expect(route.request().headers().authorization).toBe('Bearer fixture-token');
        expect(route.request().postDataJSON()).toEqual({latestVersion: '2099.1.0'});
        return route.fulfill({json: {code: 200, msg: '', data: ++skipAttempts > 1}});
    });
    await page.goto('/home/console');
    await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
    expect(checks).toEqual([]);

    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const session: SessionService = (await startApplication()).get('session');
        session.setUserInfo({...session.getUserInfo()!, roles: ['ROLE_SYSTEM_ADMIN' as RoleType]});
    });
    const title = page.getByRole('heading', {name: '发现新版本'});
    await expect(title).toHaveCount(1);
    await page.getByRole('button', {name: '联系售后人员'}).click();
    const contact = page.getByRole('dialog', {name: '联系售后人员'});
    await expect(contact.getByRole('img', {name: '联系作者'})).toBeVisible();
    await contact.getByRole('button', {name: '关闭'}).click();
    await expect(contact).toHaveCount(0);
    const skip = page.getByRole('button', {name: '跳过该版本'});
    await skip.click();
    await expect.poll(() => skipAttempts).toBe(1);
    await expect(skip).toBeEnabled();
    await expect(title).toBeVisible();
    await skip.click();
    await expect(title).toHaveCount(0);
    await page.getByRole('menuitem', {name: 'AI模型管理', exact: true}).click();
    await expect(page).toHaveURL('/home/aiModel');
    expect(checks).toEqual(['Bearer fixture-token']);
});

test('切换会话和离开工作台会取消旧检查，当前会话过期返回登录', async ({page}) => {
    await prepareWorkbench(page, 'ROLE_SYSTEM_ADMIN');
    await page.route(url => url.pathname === updateEndpoint, route => {
        if (route.request().headers().authorization !== 'Bearer expired-token') return;
        return route.fulfill({json: {code: 10002, msg: '会话已过期'}});
    });
    const check = (token: string) => page.waitForRequest(request => (
        new URL(request.url()).pathname === updateEndpoint && request.headers().authorization === 'Bearer ' + token
    ));
    const failed = (request: Awaited<ReturnType<typeof check>>) => page.waitForEvent('requestfailed', {
        predicate: failedRequest => failedRequest === request,
    });
    const changeSession = (token: string, path?: string) => page.evaluate(async ({token, path}) => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const runtime = await startApplication();
        const session: SessionService = runtime.get('session');
        session.setUserInfo({...session.getUserInfo()!, token});
        if (path) await runtime.get('router').navigate(path);
    }, {token, path});

    const initialRequest = check('fixture-token');
    await page.goto('/home/console');
    const firstAborted = failed(await initialRequest);
    const replacementRequest = check('replacement-token');
    await changeSession('replacement-token');
    expect((await firstAborted).failure()?.errorText).toBe('net::ERR_ABORTED');
    const replacementAborted = failed(await replacementRequest);

    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        await (await startApplication()).get('router').navigate('/docs/zh-cn');
    });
    await expect(page).toHaveURL('/docs/zh-cn');
    expect((await replacementAborted).failure()?.errorText).toBe('net::ERR_ABORTED');

    const expiredRequest = check('expired-token');
    await changeSession('expired-token', '/home/console');
    await expiredRequest;
    await expect(page).toHaveURL('/login');
    expect(await page.evaluate(() => localStorage.getItem('DATAVISOOL_USER_INFO'))).toBeNull();
});
