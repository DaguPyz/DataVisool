/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';
import {switchLocale, untranslatedAttributes} from './fixtures/i18n';

const pages = [
    ['/home/console', '控制台', 'Console'],
    ['/home/server', '项目列表', 'Projects'],
    ['/home/setting', '当前登录账号信息', 'Current account information'],
    ['/home/more', '帮助信息', 'Help'],
    ['/home/database', '数据源管理', 'Data Source Management'],
    ['/home/api', 'API管理', 'API Management'],
    ['/home/font', '字体管理', 'Font Management'],
    ['/home/videoResource', '视频资源管理', 'Video Resources'],
    ['/home/modelResource', '3D模型资源管理', '3D Model Resources'],
    ['/home/dynamicScript', '动态脚本管理', 'Dynamic Scripts'],
    ['/home/remoteComponent', '服务器组件', 'Server Components'],
    ['/home/releaseManagement', '发布管理', 'Release Management'],
    ['/home/aiModel', 'AI模型管理', 'AI Model Management'],
    ['/home/user', '用户管理', 'User Management'],
] as const;

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        const key = 'datavisool-i18n-locale';
        if (!localStorage.getItem(key)) localStorage.setItem(key, 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: '1', name: 'Test User', username: 'tester', token: 'fixture-token', roles: ['ROLE_SYSTEM_ADMIN'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const path = new URL(route.request().url()).pathname;
        const data = path === '/api/user/getUser/1' ? {id: '1', name: 'Test User', username: 'tester'}
            : path === '/api/assets/session' ? true
            : path === '/api/app-plugins/enabled' ? []
            : /(?:page|pageList)$/.test(path) ? {records: [], total: 0, size: 10, current: 1}
                : path.endsWith('/list') ? [] : null;
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
});

for (const [path, chinese, english] of pages) {
    test(`${path} 的正文和界面属性随语言切换`, async ({page}) => {
        await page.goto(path);
        const content = page.locator('.home-content');
        await expect(content.getByText(chinese, {exact: true}).first()).toBeVisible();
        await switchLocale(page, 'en-US');
        await expect(content.getByText(english, {exact: true}).first()).toBeVisible();
        await expect(page.locator('.datavisool-home')).not.toContainText(/[\p{Script=Han}]/u, {useInnerText: true});
        await expect.poll(() => untranslatedAttributes(page.locator('.datavisool-home'))).toEqual([]);
        await expect(page).toHaveURL(path);
        await switchLocale(page, 'zh-CN');
        await expect(content.getByText(chinese, {exact: true}).first()).toBeVisible();
    });
}

test('项目设置更新标题和脚本面板，项目名称保持原样', async ({page}) => {
    await page.goto('/home/console');
    await expect(page.getByRole('heading', {name: '控制台', exact: true})).toBeVisible();
    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).get('router').navigate('/home/projectSetting/123', {
            state: {projectId: '123', title: '用户自定义项目'},
        });
    });
    await expect(page.locator('.setting-title')).toHaveText('项目设置 - 用户自定义项目');
    await expect(page.getByRole('heading', {name: '项目动态脚本', exact: true})).toBeVisible();
    await switchLocale(page, 'en-US');
    await expect(page.locator('.setting-title')).toHaveText('Project Settings - 用户自定义项目');
    await expect(page.getByRole('heading', {name: 'Project dynamic scripts', exact: true})).toBeVisible();
    await expect(page.getByRole('tab', {name: 'Dynamic Scripts', exact: true})).toBeVisible();
    await page.reload();
    await expect(page.locator('.setting-title')).toHaveText('Project Settings - 用户自定义项目');
});

test('项目设置从地址读取项目 ID，直接访问和刷新都能加载脚本列表', async ({page}) => {
    await page.goto('/home/projectSetting/123');
    await expect(page.locator('.setting-title')).toHaveText('项目设置');
    await expect(page.getByRole('heading', {name: '项目动态脚本', exact: true})).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', {name: '项目动态脚本', exact: true})).toBeVisible();
});

test('新建项目弹窗更新默认项目名并保留用户输入', async ({page}) => {
    await page.goto('/home/server');
    await page.getByRole('button', {name: '新建项目', exact: true}).click();
    const dialog = page.locator('.new-project-dialog');
    await expect(dialog.getByPlaceholder('请输入项目名称')).toHaveValue('未命名项目');
    await switchLocale(page, 'en-US');
    const name = dialog.getByPlaceholder('Please enter a project name');
    await expect(name).toHaveValue('Untitled project');
    await expect(dialog.getByRole('button', {name: 'Create project', exact: true})).toBeVisible();

    await name.fill('Edited');
    await name.fill('Untitled project');
    await switchLocale(page, 'zh-CN');
    await expect(dialog.getByPlaceholder('请输入项目名称')).toHaveValue('Untitled project');
    await expect(dialog.getByRole('button', {name: '创建项目', exact: true})).toBeVisible();
});

const workbenchDialogs = [
    ['/home/database', '新建数据源'], ['/home/api', '新建API'], ['/home/font', '上传字体'],
    ['/home/videoResource', '上传'], ['/home/modelResource', '上传模型'], ['/home/dynamicScript', '创建'],
    ['/home/remoteComponent', '上传'], ['/home/aiModel', '新建连接'], ['/home/user', '新建用户'],
] as const;

for (const [path, action] of workbenchDialogs) {
    test(`${path} 的操作弹窗保持打开并更新文案`, async ({page}) => {
        await page.goto(path);
        await page.locator('.home-content').getByRole('button', {name: action, exact: true}).first().click();
        const dialog = page.getByRole('dialog').filter({visible: true});
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(/[\p{Script=Han}]/u, {useInnerText: true});
        await switchLocale(page, 'en-US');
        await expect(dialog).toBeVisible();
        await expect(dialog).not.toContainText(/[\p{Script=Han}]/u, {useInnerText: true});
        await expect.poll(() => untranslatedAttributes(dialog)).toEqual([]);
        await switchLocale(page, 'zh-CN');
        await expect(dialog).toContainText(/[\p{Script=Han}]/u, {useInnerText: true});
    });
}

test('设置的通用、品牌和关于子页随语言切换', async ({page}) => {
    await page.goto('/home/setting');
    const nav = page.locator('[class*="navCard"]');
    const body = page.locator('[class*="contentCard"]');
    for (const [chinese, english] of [['通用', 'General'], ['品牌', 'Brand'], ['关于', 'About']]) {
        await nav.getByText(chinese, {exact: true}).click();
        await switchLocale(page, 'en-US');
        await expect(nav.getByText(english, {exact: true})).toBeVisible();
        // A文 is the decorative language icon, not a label.
        await expect.poll(async () => (await body.innerText()).replace(/^A文$/m, '')).not.toMatch(/[\p{Script=Han}]/u);
        await expect.poll(() => untranslatedAttributes(body)).toEqual([]);
        await switchLocale(page, 'zh-CN');
        await expect(nav.getByText(chinese, {exact: true})).toBeVisible();
    }
});
