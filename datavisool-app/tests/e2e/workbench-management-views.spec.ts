/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';

const pages = [
    {path: 'api', endpoint: '/api/commonApi/pageList', selection: '选择 API', detail: {method: 'PATCH', url: '/reports/daily'}},
    {path: 'font', endpoint: '/api/font/pageList', selection: '选择字体', checkbox: true},
    {path: 'dynamicScript', endpoint: '/api/dynamicScript/pageList', selection: /^(选择脚本|取消选择)$/, detail: {type: 'REMOTE', url: 'https://example.test/report.js'}},
    {path: 'modelResource', endpoint: '/api/model/page', selection: '选择模型', detail: {type: 'GLB', size: 2097152, url: '/static/model/report.glb'}},
    {path: 'videoResource', endpoint: '/api/video/page', selection: /选择视频/, checkbox: true, detail: {type: 'video/mp4', url: '/static/videos/report.mp4'}},
    {path: 'remoteComponent', endpoint: '/api/remote/component/pageList', selection: /^(选择组件|取消选择组件)$/, detail: {url: '/static/components/report.js'}},
    {path: 'releaseManagement', endpoint: '/api/release/pageList', selection: '选择项目', defaultList: true, detail: {state: 1, encrypt: true}},
    {path: 'aiModel', endpoint: '/api/aiModel/pageList', selection: /^(选择模型|取消选择)$/, detail: {provider: 'deepseek', baseUrl: 'https://example.test/v1'}},
    {path: 'user', endpoint: '/api/user/pageList', selection: '选择用户', defaultList: true, detail: {username: 'report-editor', email: 'editor@example.test'}},
];

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: '1', name: '测试管理员', username: 'tester', token: 'fixture-token', roles: ['ROLE_SYSTEM_ADMIN'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({
        json: {code: 200, msg: '', data: route.request().url().endsWith('/api/user/getUser/1')
            ? {id: '1', name: '测试管理员', username: 'tester'} : []},
    }));
});

for (const entry of pages) {
    test(`${entry.path} 切换视图保留当前页、搜索文本和选中项`, async ({page}) => {
        const requests: number[] = [];
        const releaseStates = new Map<string, number>();
        const query = '运营报表';
        const name = (current: number) => `${query} ${current}`;
        if (entry.path === 'releaseManagement') {
            await page.route('**/api/release/update', async route => {
                const {id, state} = route.request().postDataJSON();
                releaseStates.set(id, state);
                await route.fulfill({json: {code: 200, msg: '', data: true}});
            });
        }
        await page.route(url => url.pathname === entry.endpoint, async route => {
            const {current} = route.request().postDataJSON();
            requests.push(current);
            const id = String(current);
            const record = {id, name: name(current), componentName: name(current), ...entry.detail};
            const state = releaseStates.get(id);
            await route.fulfill({json: {
                code: 200, msg: '', data: {
                    records: [state === undefined ? record : {...record, state}],
                    total: 2, current, size: 1,
                },
            }});
        });

        await page.goto(`/home/${entry.path}`);
        const content = page.locator('.home-content');
        const search = content.locator('header').getByRole('textbox');
        await expect(content.getByText(name(1), {exact: true})).toBeVisible();
        const searched = page.waitForResponse(response => new URL(response.url()).pathname === entry.endpoint &&
            response.request().postDataJSON()?.searchValue === query);
        await search.fill(query);
        await search.press('Enter');
        await searched;

        const pageTwo = content.getByRole('button', {name: '第 2 页', exact: true});
        await pageTwo.click();
        const record = content.locator('article').filter({hasText: name(2)});
        await expect(record).toBeVisible();
        const choice = record.getByRole(entry.checkbox ? 'checkbox' : 'button', {name: entry.selection, exact: true});
        if (entry.checkbox ? !await choice.isChecked() : await choice.getAttribute('aria-pressed') !== 'true') {
            await choice.press('Space');
        }
        const switcher = content.getByRole('group', {name: '切换视图'});
        const initial = switcher.getByRole('button', {name: entry.defaultList ? '列表视图' : '卡片视图'});
        const other = switcher.getByRole('button', {name: entry.defaultList ? '卡片视图' : '列表视图'});
        await expect(initial).toHaveAttribute('aria-pressed', 'true');
        const listRequests = requests.length;
        await other.press('Space');
        await expect(other).toHaveAttribute('aria-pressed', 'true');
        await expect(pageTwo).toHaveAttribute('aria-current', 'page');
        await expect(search).toHaveValue(query);
        await expect(record).toBeVisible();
        if (entry.checkbox) await expect(choice).toBeChecked();
        else await expect(choice).toHaveAttribute('aria-pressed', 'true');
        expect(requests).toHaveLength(listRequests);

        if (entry.path === 'releaseManagement') {
            const update = page.waitForRequest(request => new URL(request.url()).pathname === '/api/release/update');
            await record.getByRole('switch').click();
            expect((await update).postDataJSON()).toEqual({id: '2', state: 0});
            await expect(record.getByRole('switch')).not.toBeChecked();
            await initial.click();
            await expect(record.getByRole('switch')).not.toBeChecked();
            await other.click();
        }

        await page.reload();
        await expect(other).toHaveAttribute('aria-pressed', 'true');
    });
}

test('视频列表保留预览、焦点恢复和勾选状态', async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.route('**/static/videos/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname === '/api/video/page', route => route.fulfill({
        json: {code: 200, msg: '', data: {
            records: [{id: '1', name: '园区导览.mp4', type: 'video/mp4', url: '/static/videos/report.mp4'}],
            total: 1, current: 1, size: 10,
        }},
    }));
    await page.goto('/home/videoResource');
    const item = page.locator('article').filter({hasText: '园区导览.mp4'});
    const checkbox = item.getByRole('checkbox');
    await checkbox.click();
    await page.getByRole('button', {name: '列表视图'}).click();
    const preview = item.getByRole('button', {name: '预览视频 园区导览.mp4'});
    await preview.click();
    await expect(page.getByRole('dialog', {name: '预览视频 园区导览.mp4'})).toBeVisible();
    await expect(page.locator('video')).toHaveAttribute('src', /\/static\/videos\/report\.mp4$/);
    await page.keyboard.press('Escape');
    await expect(preview).toBeFocused();
    await expect(checkbox).toBeChecked();
    await item.getByRole('button', {name: '更多操作'}).click();
    await expect(page.getByRole('menuitem', {name: '重命名', exact: true})).toBeVisible();
});

test('插件管理切换视图保留组合筛选、详情和卸载确认', async ({page}) => {
    const pluginId = 'fixture.report-helper';
    await page.route(url => url.pathname === '/api/app-plugins', route => route.fulfill({
        json: {code: 200, msg: '', data: [{
            pluginId, pluginVersion: '1.2.0', enabled: false, createTime: '2026-11-23T12:00:00',
            manifest: {id: pluginId, name: '报表助手', category: 'service', version: '1.2.0', sdk: '^0.1.1', provides: []},
        }]},
    }));
    await page.goto('/home/plugins');
    const search = page.getByLabel('搜索插件', {exact: true});
    const source = page.getByLabel('来源', {exact: true});
    await search.fill('fixture.report');
    await source.click();
    await page.getByRole('option', {name: '脚手架安装', exact: true}).click();
    const row = page.getByRole('row').filter({hasText: pluginId});
    await expect(row).toContainText('已停用');
    await page.getByRole('button', {name: '卡片视图'}).click();
    await expect(search).toHaveValue('fixture.report');
    await expect(source).toContainText('脚手架安装');
    const cardTitle = page.getByRole('button', {name: '报表助手', exact: true});
    const card = page.getByRole('article').filter({has: cardTitle});
    await expect(card.getByText('未激活', {exact: true})).toBeVisible();
    await cardTitle.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(pluginId);
    await expect(dialog).toContainText('1.2.0');
    await expect(dialog).toContainText('已停用');
    await dialog.getByRole('button', {name: '卸载', exact: true}).click();
    await expect(dialog.getByRole('button', {name: '确认卸载'})).toBeVisible();
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await dialog.getByRole('button', {name: '关闭', exact: true}).click();
    await page.getByRole('button', {name: '列表视图'}).click();
    await expect(row).toContainText('已停用');
});
