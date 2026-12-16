/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {generateKeyPairSync} from 'node:crypto';
import {expect, test, type Route} from '@playwright/test';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/settings';
import type {} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const listPages = [
    ['/home/database', '数据源管理', '/api/commonDatabase/pageList'],
    ['/home/api', 'API管理', '/api/commonApi/pageList'],
    ['/home/font', '字体管理', '/api/font/pageList'],
    ['/home/videoResource', '视频资源管理', '/api/video/page'],
    ['/home/dynamicScript', '动态脚本管理', '/api/dynamicScript/pageList'],
    ['/home/modelResource', '3D模型资源管理', '/api/model/page'],
    ['/home/remoteComponent', '服务器组件', '/api/remote/component/pageList'],
    ['/home/releaseManagement', '发布管理', '/api/release/pageList'],
    ['/home/aiModel', 'AI模型管理', '/api/aiModel/pageList'],
    ['/home/user', '用户管理', '/api/user/pageList'],
] as const;

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: '1', name: '测试用户', username: 'tester', token: 'feature-token', roles: ['ROLE_SYSTEM_ADMIN'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', async route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/api/aiDriven/model/providers' || path === '/api/app-plugins/enabled') {
            await route.fulfill({json:{code:200, data:[], msg:''}});
            return;
        }
        const body = route.request().postDataJSON();
        await route.fulfill({json: {code: 200, data: {records: [], total: 0, size: body?.size ?? 10, current: 1}, msg: ''}});
    });
});

for (const [path, title, endpoint] of listPages) {
    test(`${title}原地址和授权列表请求`, async ({page}) => {
        const request = page.waitForRequest(req => new URL(req.url()).pathname === endpoint);
        await page.goto(path);
        await expect(page.getByRole('heading', {name: title, exact: true})).toBeVisible();
        await expect(page).toHaveURL(path);
        const sent = await request;
        expect(sent.method()).toBe('POST');
        expect(sent.headers().authorization).toBe('Bearer feature-token');
        expect(sent.postDataJSON()).toMatchObject({current: 1, size: expect.any(Number)});
    });
}

test('设置保留旧地址、账号信息和帮助文档入口', async ({page}) => {
    const account = page.waitForRequest(req => new URL(req.url()).pathname === '/api/user/getUser/1');
    await page.goto('/home/userInfo');
    await expect(page).toHaveURL('/home/setting');
    await expect(page.getByText('显示名称', {exact: true})).toBeVisible();
    expect((await account).headers().authorization).toBe('Bearer feature-token');

    await page.getByRole('menuitem', {name: '帮助', exact: true}).click();
    await expect(page).toHaveURL('/home/more');
    await expect(page.getByRole('heading', {name: '帮助信息'})).toBeVisible();
    await expect(page.getByRole('link', {name: /使用文档/})).toHaveAttribute('href', process.env.VITE_USER_GUIDE_URL?.trim() || '/docs');
});

test('窄屏帮助页支持键盘打开视频教程和联系二维码', async ({page, context}) => {
    await page.setViewportSize({width: 390, height: 844});
    await context.route('https://www.bilibili.com/**', route => route.fulfill({
        contentType: 'text/html',
        body: '<title>教程预览</title>',
    }));
    await page.goto('/home/more');
    const help = page.locator('.home-route');
    const video = help.getByRole('button', {name: /^视频教程/});
    const popup = context.waitForEvent('page');
    await video.press('Enter');
    const tutorial = await popup;
    await expect(tutorial).toHaveURL(/^https:\/\/www\.bilibili\.com\/video\/BV1z1421m7v2\//);
    expect(await tutorial.evaluate(() => window.opener)).toBeNull();
    await tutorial.close();

    for (const label of [/^联系支持/, /^社区交流/]) {
        const trigger = help.getByRole('button', {name: label});
        await trigger.press('Enter');
        const qr = page.getByRole('dialog', {name: '微信扫码添加'});
        await expect(qr).toBeVisible();
        await expect.poll(() => qr.getByRole('img', {name: '联系作者'}).evaluate(image => (image as HTMLImageElement).naturalWidth))
            .toBeGreaterThan(0);
        await page.keyboard.press('Escape');
        await expect(qr).toHaveCount(0);
        await expect(trigger).toBeFocused();
    }
    expect(await help.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test('设置页校验空显示名称并支持取消编辑', async ({page}) => {
    await page.goto('/home/setting');
    await page.getByRole('button', {name: '编辑显示名称', exact: true}).click();

    const input = page.getByPlaceholder('请输入显示名称');
    await input.fill('');
    await page.getByRole('button', {name: '保存', exact: true}).click();
    await expect(page.getByRole('alert').filter({hasText: '请输入显示名称'})).toBeVisible();
    await page.getByRole('button', {name: '取消', exact: true}).click();
    await expect(input).toHaveCount(0);
});

test('设置分区可独立停用，移除当前项后显示剩余的第一项', async ({page}) => {
    await page.goto('/home/setting');
    const nav = page.locator('[class*="navCard"]');
    const body = page.locator('[class*="contentCard"]');
    const items = nav.getByRole('menuitem');
    await expect(items).toHaveText(['账号', '通用', '品牌', '关于', '开发模式']);
    await nav.getByRole('menuitem', {name: '品牌'}).click();
    await expect(body.getByText('品牌设置', {exact: true})).toBeVisible();

    const stop = (id: string) => page.evaluate(async id => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).stopPlugin(id);
    }, id);
    await stop('settings-account');
    await expect(items).toHaveText(['通用', '品牌', '关于', '开发模式']);
    await expect(body.getByText('品牌设置', {exact: true})).toBeVisible();
    await page.getByRole('button', {name: '账号菜单'}).click();
    await expect(page.getByText('退出登录', {exact: true})).toBeVisible();
    await expect(page.getByText('账号设置', {exact: true})).toHaveCount(0);
    await stop('settings-brand');
    await expect(body.getByText('界面语言', {exact: true})).toBeVisible();
    await stop('settings-general');
    await expect(body.getByRole('button', {name: /报告问题/})).toBeVisible();
    await stop('settings-about');
    await expect(items).toHaveText(['开发模式']);
    await expect(body.getByLabel('本机开发地址')).toBeVisible();
    await expect(page).toHaveURL('/home/setting');
});

test('设置页按插件声明的顺序展示分区，支持只启用部分内置插件', async ({page}) => {
    await page.route('**/src/index.tsx', route => route.abort());
    await page.goto('/home/setting');
    const runtime = await page.evaluateHandle(async () => {
        const pluginsPath = '/src/bootstrap/appPlugins.ts';
        const runtimePath = '/src/bootstrap/createAppRuntime.ts';
        const {createAppPlugins} = await import(/* @vite-ignore */ pluginsPath);
        const {createAppRuntime, mountAppRuntime} = await import(/* @vite-ignore */ runtimePath);
        const extra: Plugin = {
            id: 'fixture-settings', version: '1.0.0', requires: ['settings'], provides: [],
            activate(context) {
                const withdraw = context.settings.registerSection({
                    id: 'fixture', order: 50, title: '测试分区', View: () => '扩展插件内容',
                });
                context.onStop({withdraw});
            },
        };
        const homeFixture: Plugin = {
            id: 'fixture-home', version: '1.0.0', requires: ['workbenchPages'], provides: [],
            activate(context) {
                const page = context.workbenchPages.registerPage({key: 'console', render: () => null});
                context.onStop(page);
                context.onDispose(page.dispose);
            },
        };
        const disabled = new Set(['app-plugin-loader', 'console', 'plugin-management']);
        const plugins = createAppPlugins().filter(({id}: Plugin) =>
            !disabled.has(id) && (!id.startsWith('settings-') || id === 'settings-about'));
        const runtime = await createAppRuntime([homeFixture, extra, ...plugins]);
        await mountAppRuntime(runtime, document.getElementById('root')!);
        return runtime;
    });
    const nav = page.locator('[class*="navCard"]');
    await expect(nav.getByRole('menuitem')).toHaveText(['关于', '测试分区']);
    await expect(page.getByRole('button', {name: /报告问题/})).toBeVisible();
    await nav.getByRole('menuitem', {name: '测试分区'}).click();
    await expect(page.getByText('扩展插件内容', {exact: true})).toBeVisible();
    await runtime.evaluate(async app => {
        await app.stopPlugin('settings-about');
        await app.stopPlugin('fixture-settings');
    });
    await expect(nav).toHaveCount(0);
    await expect(page.getByText('暂无配置项', {exact: true})).toBeVisible();
    await runtime.dispose();
});

test('账号设置保存中切换分区，返回时仍能收到保存结果', async ({page}) => {
    const {publicKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
    await page.route('**/api/security/getEncryptKey', route => route.fulfill({
        json: {code: 200, msg: '', data: {key: publicKey.export({format: 'pem', type: 'spki'})}},
    }));
    let receive!: (route: Route) => void;
    const update = new Promise<Route>(resolve => { receive = resolve; });
    await page.route('**/api/user/update', receive);
    await page.goto('/home/setting');
    await page.getByRole('button', {name: '编辑显示名称'}).click();
    await page.getByPlaceholder('请输入显示名称').fill('新的显示名');
    await page.getByRole('button', {name: '保存', exact: true}).click();
    const pending = await update;
    const nav = page.locator('[class*="navCard"]');
    await nav.getByRole('menuitem', {name: '关于'}).click();
    await nav.getByRole('menuitem', {name: '账号'}).click();
    await expect(page.getByRole('button', {name: '编辑显示名称'})).toBeVisible();
    await pending.fulfill({json: {code: 200, msg: '', data: true}});
    await expect(page.locator('[class*="accountFieldValue"]').filter({hasText: '新的显示名'})).toHaveText('新的显示名');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO')!).name)).toBe('新的显示名');
});

test('停用品牌设置会等待上传并通知工作台刷新图片', async ({page}) => {
    const image = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    await page.route('**/static/logo/**', route => route.fulfill({body: image, contentType: 'image/gif'}));
    let receive!: (route: Route) => void;
    const upload = new Promise<Route>(resolve => { receive = resolve; });
    await page.route('**/api/config/updateMainLogo', receive);
    await page.goto('/home/setting');
    const brand = page.locator('[class*="navCard"]').getByRole('menuitem', {name: '品牌'});
    await brand.click();
    const licenseNotice = /替换品牌主图或 LOGO 前，须取得许可方的书面授权。/;
    const mainImage = page.getByRole('button', {name: /品牌主图/});
    await expect(page.getByText(licenseNotice)).toBeVisible();
    await expect(mainImage).toHaveAccessibleDescription(licenseNotice);
    await expect(page.getByRole('button', {name: /品牌LOGO/})).toHaveAccessibleDescription(licenseNotice);
    const chooser = page.waitForEvent('filechooser');
    await mainImage.click();
    await (await chooser).setFiles({name: 'brand.gif', mimeType: 'image/gif', buffer: image});
    const pending = await upload;
    const stopping = page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).stopPlugin('settings-brand');
    });
    await expect(brand).toBeVisible();
    await pending.fulfill({json: {code: 200, msg: '', data: true}});
    await stopping;
    await expect(brand).toHaveCount(0);
    await expect(page.locator('.sidebar-brand-main')).toHaveAttribute('src', /\?\d+$/);
});

test('登录和取公钥均使用匿名请求，成功后由会话保存新账号', async ({page}) => {
    const {publicKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
    await page.route('**/api/security/getEncryptKey', route => {
        expect(route.request().headers().authorization).toBeUndefined();
        return route.fulfill({json: {code: 200, msg: '', data: {key: publicKey.export({format: 'pem', type: 'spki'})}}});
    });
    await page.route('**/api/authenticate/login', route => {
        expect(route.request().headers().authorization).toBeUndefined();
        expect(route.request().postDataJSON()).toMatchObject({username: 'new-user', password: {encryptedData: expect.any(String)}});
        return route.fulfill({json: {code: 200, msg: '', data: {
            id: '2', name: '新用户', username: 'new-user', token: 'new-fixture-token', roles: ['ROLE_USER'],
        }}});
    });
    await page.goto('/login');
    await page.getByLabel('用户名').fill('new-user');
    await page.getByLabel('密码').fill('test-password');
    await page.getByRole('button', {name: '登录', exact: true}).click();
    await expect(page).toHaveURL('/home/console');
    const user = await page.evaluate(() => JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO')!));
    expect(user).toMatchObject({id: '2', token: 'new-fixture-token'});
});

test('视频上传由请求服务发送表单并将上传进度传给页面', async ({page}) => {
    // A Playwright route pauses the upload before network progress can reach the browser.
    await page.addInitScript(() => {
        const send = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.send = function(body) {
            send.call(this, body);
            if (body instanceof FormData && body.has('files')) {
                this.upload.dispatchEvent(new ProgressEvent('progress', {lengthComputable: true, loaded: 25, total: 100}));
            }
        };
    });
    let receive!: (route: Route) => void;
    const upload = new Promise<Route>(resolve => { receive = resolve; });
    await page.route('**/api/video/upload', receive);
    await page.goto('/home/videoResource');
    await page.getByRole('main').getByRole('button', {name: '上传', exact: true}).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input[type=file]').setInputFiles({
        name: 'fixture.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(256 * 1024),
    });
    await dialog.getByRole('button', {name: '上传', exact: true}).click();
    const pending = await upload;
    const request = pending.request();
    expect(request.headers().authorization).toBe('Bearer feature-token');
    expect(request.headers()['content-type']).toMatch(/^multipart\/form-data;\s*boundary=/);
    expect(request.postData()).toContain('filename="fixture.mp4"');
    await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    await pending.fulfill({json: {code: 200, msg: '', data: [{id: 'video-fixture'}]}});
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('上传成功', {exact: true})).toBeVisible();
});

test('项目脚本和全局脚本的查询范围相互独立', async ({page}) => {
    const endpoint = '/api/dynamicScript/pageList';
    await page.goto('/home/dynamicScript');
    await expect(page.getByRole('heading', {name: '动态脚本管理'})).toBeVisible();

    const scoped = page.waitForRequest(req => new URL(req.url()).pathname === endpoint);
    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const runtime = await startApplication();
        await runtime.get('router').navigate('/home/projectSetting/123', {state: {projectId: '123', title: '示例项目'}});
    });
    expect((await scoped).postDataJSON()).toMatchObject({projectId: '123'});
    await expect(page.getByRole('heading', {name: '项目动态脚本'})).toBeVisible();

    const global = page.waitForRequest(req => new URL(req.url()).pathname === endpoint);
    await page.goBack();
    expect((await global).postDataJSON()).not.toHaveProperty('projectId');
    await expect(page.getByRole('heading', {name: '动态脚本管理'})).toBeVisible();
});
