/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import {switchLocale} from './fixtures/i18n';

const adminUser = {
    id: '1',
    name: 'Test User',
    username: 'tester',
    token: 'fixture-token',
    roles: ['ROLE_SYSTEM_ADMIN'],
};

async function installWorkbenchMocks(page: Page, recordsByPath: Record<string, unknown>) {
    await page.addInitScript(user => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify(user));
    }, adminUser);
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const path = new URL(route.request().url()).pathname;
        const data = path === '/api/user/getUser/1' ? {id: '1', name: 'Test User', username: 'tester'}
            : Object.hasOwn(recordsByPath, path) ? recordsByPath[path]
                : /(?:page|pageList)$/.test(path) ? {records: [], total: 0, size: 10, current: 1}
                    : path.endsWith('/list') ? [] : null;
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
}

test('非空项目列表的操作菜单和删除确认随语言更新，项目名称与描述保持原值', async ({page}) => {
    const projectName = '用户自定义项目 Alpha';
    const projectDescription = '仅供业务团队使用';
    await installWorkbenchMocks(page, {
        '/api/project/pageList': {
            records: [{id: 'i18n-project-1', name: projectName, des: projectDescription, updateTime: '2026-11-23'}],
            total: 1,
            size: 6,
            current: 1,
        },
    });

    await page.goto('/home/server');
    const card = page.locator('.project-list-item').filter({hasText: projectName});
    await expect(card).toContainText(projectName);
    await expect(card).toContainText(projectDescription);
    await page.getByRole('button', {name: '列表视图'}).press('Space');
    await expect(page.getByRole('button', {name: '列表视图'})).toHaveAttribute('aria-pressed', 'true');
    await card.getByRole('button', {name: '更多操作', exact: true}).click();
    await expect(page.getByRole('menuitem', {name: '删除', exact: true})).toBeVisible();

    await switchLocale(page, 'en-US');
    await expect(page.getByRole('button', {name: 'List view'})).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', {name: 'Card view'})).toHaveAttribute('aria-pressed', 'false');
    await expect(card.getByRole('button', {name: 'Edit', exact: true})).toBeVisible();
    await expect(card.getByRole('button', {name: 'Preview', exact: true})).toBeVisible();
    await expect(card.getByRole('button', {name: 'More actions', exact: true})).toBeVisible();
    await expect(page.getByRole('menuitem', {name: 'Delete', exact: true})).toBeVisible();
    await expect(card).toContainText(projectName);
    await expect(card).toContainText(projectDescription);
    await page.getByRole('menuitem', {name: 'Delete', exact: true}).click();

    const confirmation = page.getByRole('dialog').filter({visible: true}).last();
    await expect(confirmation).toContainText('Delete confirmation');
    await expect(confirmation).toContainText('Delete this project?');
    await switchLocale(page, 'zh-CN');
    await expect(confirmation).toContainText('删除确认');
    await expect(confirmation).toContainText('确定要删除该项目吗？');
    await expect(card).toContainText(projectName);
    await expect(card).toContainText(projectDescription);
});

test('数据库列表的名称和描述保持原值，视图切换和删除确认随语言更新', async ({page}) => {
    const sourceName = '业务报表数据源';
    const sourceDescription = '客户提供的生产库连接';
    await installWorkbenchMocks(page, {
        '/api/commonDatabase/pageList': {
            records: [{id: 'i18n-database-1', name: sourceName, des: sourceDescription, type: 'mysql'}],
            total: 1,
            size: 10,
            current: 1,
        },
    });

    await page.goto('/home/database');
    await page.getByRole('button', {name: '列表视图'}).click();
    const card = page.locator('article').filter({hasText: sourceName});
    await expect(card).toContainText(sourceDescription);
    await card.getByRole('button', {name: '删除', exact: true}).click();

    const confirmation = page.locator('.datavisool-global-modal-card');
    await expect(confirmation).toHaveCount(1);
    await expect(confirmation).toContainText('确定删除该数据库链接吗？');
    await switchLocale(page, 'en-US');
    await expect(page.getByRole('group', {name: 'Database view'}).getByRole('button', {name: 'List view'}))
        .toHaveAttribute('aria-pressed', 'true');
    await expect(confirmation).toContainText('Delete this database connection?');
    await expect(confirmation.getByRole('button', {name: 'Cancel', exact: true})).toBeVisible();
    await expect(card).toContainText(sourceName);
    await expect(card).toContainText(sourceDescription);
    await switchLocale(page, 'zh-CN');
    await expect(confirmation).toContainText('确定删除该数据库链接吗？');
    await expect(confirmation.getByRole('button', {name: '取消', exact: true})).toBeVisible();
});

test('创建数据库连接切换语言保留折叠项和输入，短窗口内可见脚本风险与操作按钮', async ({page}) => {
    await installWorkbenchMocks(page, {});
    await page.setViewportSize({width: 842, height: 473});
    await page.goto('/home/database');
    await page.getByRole('button', {name: '新建数据源'}).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('连接名称')).toBeFocused();
    await dialog.getByLabel('连接名称').fill('园区运营库');
    const url = 'jdbc:mysql://db.example.com:3306/park_ops';
    await dialog.getByText('更多设置').click();
    await dialog.getByLabel('连接 URL').fill(url);
    await dialog.getByText('更多设置').click();
    await dialog.getByRole('switch').click();
    await expect(dialog.getByRole('alert')).toBeInViewport({ratio: 1});

    await switchLocale(page, 'en-US');
    await expect(dialog.getByRole('switch')).toBeChecked();
    await expect(dialog.getByLabel('Connection name')).toHaveValue('园区运营库');
    await expect(dialog.getByLabel('Connection URL')).toBeHidden();
    await dialog.getByText('More settings').click();
    await expect(dialog.getByLabel('Connection URL')).toHaveValue(url);
    await expect(dialog.getByRole('combobox', {name: 'Database type'})).toBeVisible();
    await page.setViewportSize({width: 320, height: 568});
    await expect(dialog.getByRole('button', {name: 'Create connection'})).toBeInViewport({ratio: 1});
    await expect(dialog.getByRole('button', {name: 'Cancel'})).toBeInViewport({ratio: 1});
    await dialog.getByRole('button', {name: 'Close', exact: true}).click();
    await expect(dialog).toHaveCount(0);
});

test('新建 API 切换语言保留输入和当前标签，窄窗口可操作全屏和底栏', async ({page}) => {
    await installWorkbenchMocks(page, {});
    await page.goto('/home/api');
    await page.locator('main').getByRole('button', {name: '新建API'}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('API 名称')).toBeFocused();
    await dialog.getByLabel('API 名称').fill('园区能耗统计');
    await dialog.getByLabel('请求地址').fill('/park/energy');
    await dialog.getByRole('tab', {name: '请求头'}).click();

    await switchLocale(page, 'en-US');
    await expect(dialog.getByLabel('API name')).toHaveValue('园区能耗统计');
    await expect(dialog.getByLabel('Request URL')).toHaveValue('/park/energy');
    await expect(dialog.getByRole('combobox', {name: 'Request method'})).toHaveText('GET');
    await expect(dialog.getByRole('tab', {name: 'Request headers'})).toHaveAttribute('aria-selected', 'true');
    await page.setViewportSize({width: 320, height: 480});
    await expect(dialog.getByRole('button', {name: 'Test', exact: true})).toBeInViewport({ratio: 1});
    await expect(dialog.getByRole('button', {name: 'Create', exact: true})).toBeInViewport({ratio: 1});
    await dialog.getByRole('tab', {name: 'Test result'}).click();
    await dialog.getByRole('button', {name: 'Edit code in full screen'}).click();
    const full = page.getByRole('dialog', {name: 'Full-screen code editor'});
    await expect(full.getByRole('button', {name: 'Save'})).toBeDisabled();
    await full.getByRole('button', {name: 'Cancel'}).click();
    await dialog.getByRole('button', {name: 'Close', exact: true}).click();
    await expect(dialog).toHaveCount(0);
});

test('非空公共 API 的名称和 URL 保持原值，行内操作及确认框随语言更新', async ({page}) => {
    const apiName = '客户自定义查询 API';
    const apiUrl = '/api/tenant/report/客户列表';
    await installWorkbenchMocks(page, {
        '/api/commonApi/pageList': {
            records: [{id: 'i18n-api-1', name: apiName, method: 'GET', url: apiUrl}],
            total: 1,
            size: 10,
            current: 1,
        },
    });

    await page.goto('/home/api');
    await page.getByRole('button', {name: '列表视图'}).click();
    const card = page.locator('article').filter({hasText: apiName});
    await expect(card).toContainText(apiName);
    await expect(card).toContainText(apiUrl);
    await expect(card.getByRole('button', {name: '编辑', exact: true})).toBeVisible();
    await expect(card.getByRole('button', {name: '复制', exact: true})).toBeVisible();
    await card.getByRole('button', {name: '删除', exact: true}).click();

    const confirmation = page.locator('.datavisool-global-modal-card').last();
    await expect(confirmation).toContainText('确定删除该公共API吗？');
    await switchLocale(page, 'en-US');
    await expect(page.getByRole('group', {name: 'Switch view'}).getByRole('button', {name: 'List view'}))
        .toHaveAttribute('aria-pressed', 'true');
    await expect(card.getByRole('button', {name: 'Edit', exact: true})).toBeVisible();
    await expect(card.getByRole('button', {name: 'Copy', exact: true})).toBeVisible();
    await expect(confirmation).toContainText('Delete this public API?');
    await expect(confirmation.getByRole('button', {name: 'OK', exact: true})).toBeVisible();
    await expect(card).toContainText(apiName);
    await expect(card).toContainText(apiUrl);
    await switchLocale(page, 'zh-CN');
    await expect(confirmation).toContainText('确定删除该公共API吗？');
});
