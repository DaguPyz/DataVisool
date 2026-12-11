/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test, type Page, type Route} from '@playwright/test';
import type {InstalledAppPlugin} from '@datavisool/sdk/plugin/contracts/appPluginLoader';

type PageData = {total: number; records: Record<string, unknown>[]};
type DashboardData = Record<string, PageData>;
const pluginListPath = '/api/app-plugins';
const sampleInstalledPlugins = [
    {id: 'example.tools', name: '工作台工具', enabled: true},
    {id: 'example.chart', name: '示例图表', enabled: false},
].map(({id, name, enabled}): InstalledAppPlugin => ({
    pluginId: id,
    pluginVersion: '1.0.0',
    enabled,
    manifest: {
        protocolVersion: 1, id, name, category: 'workbench', version: '1.0.0',
        sdk: '*', entry: 'entry.js', requires: [], runtimeRequires: [], provides: [],
    },
    entryUrl: `/static/plugins/${id}/entry.js`,
    createTime: '2026-11-01T00:00:00',
}));

const day = (daysAgo: number) => {
    const value = new Date();
    value.setHours(12, 0, 0, 0);
    value.setDate(value.getDate() - daysAgo);
    return [value.getFullYear(), value.getMonth() + 1, value.getDate(), 0, 0, 0];
};

function sampleData(recordDate = day): DashboardData {
    return {
        '/api/project/pageList': {total: 12, records: [{id: 'p1', name: '示例项目', updateTime: recordDate(7)}]},
        '/api/font/pageList': {total: 2, records: [{id: 'f1', name: '示例字体', updateTime: recordDate(8)}]},
        '/api/video/page': {total: 3, records: [{id: 'v1', name: '示例视频', updateTime: recordDate(9)}]},
        '/api/model/page': {total: 4, records: [{id: 'm1', name: '示例模型', updateTime: recordDate(10)}]},
        '/api/dynamicScript/pageList': {total: 5, records: [{id: 's1', name: '示例脚本', updateTime: recordDate(6)}]},
        '/api/aiModel/pageList': {total: 6, records: [{id: 'a1', name: '示例AI模型', updateTime: recordDate(5)}]},
        '/api/remote/component/pageList': {total: 7, records: [{id: 'c1', componentName: '示例组件', updateTime: recordDate(4)}]},
        '/api/commonDatabase/pageList': {total: 8, records: [{id: 'd1', name: '示例数据库', updateTime: recordDate(3)}]},
        '/api/commonApi/pageList': {total: 9, records: [{id: 'api1', name: '示例接口', updateTime: recordDate(2)}]},
        '/api/release/pageList': {total: 10, records: [
            {id: 'r1', name: '最新发布', description: '发布说明', updateTime: recordDate(0), state: true, expirationDate: 30},
            {id: 'r2', name: '已停用发布', updateTime: recordDate(1), state: false},
            {id: 'r3', name: '状态未知发布', updateTime: recordDate(4)},
            {id: 'r4', name: '较早发布', updateTime: recordDate(5), state: 1},
            {id: 'r5', name: '历史发布', updateTime: recordDate(6), state: 0},
            {id: 'r6', name: '超出展示数量', updateTime: recordDate(7), state: true},
        ]},
    };
}

async function prepareDashboard(page: Page, options: {
    data?: DashboardData;
    installedPlugins?: readonly InstalledAppPlugin[];
    role?: string;
    handler?: (route: Route, path: string) => Promise<boolean>;
} = {}) {
    const data = options.data ?? sampleData();
    await page.addInitScript((role) => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'test-user', name: '测试用户', username: 'tester', token: 'test-token', roles: [role],
        }));
    }, options.role ?? 'ROLE_SYSTEM_ADMIN');
    await page.route('**/static/logo/**', (route) => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (!path.startsWith('/api/')) return route.continue();
        if (options.handler && await options.handler(route, path)) return;
        const response = path === pluginListPath
            ? options.installedPlugins ?? []
            : path === `${pluginListPath}/enabled` ? [] : data[path] ?? {total: 0, records: []};
        await route.fulfill({json: {code: 200, msg: '成功', data: response}});
    });
    await page.goto('/home/console');
}

const dashboard = (page: Page) => page.locator('[aria-busy]').filter({has: page.getByRole('heading', {name: '控制台', exact: true})});
const loaded = async (page: Page) => expect(dashboard(page)).toHaveAttribute('aria-busy', 'false');
const resourceRing = (page: Page) => page.getByRole('img', {name: '资源占比', exact: true});
const activityHeatmap = (page: Page) => page.getByRole('grid', {name: '每日更新热力图', exact: true});

test('展示指标、资源分布、最近更新和发布记录', async ({page}) => {
    await prepareDashboard(page, {role: 'ROLE_USER'});
    await loaded(page);
    await expect(page.getByRole('button', {name: '通知功能暂未开放'})).toBeDisabled();
    const kpis = page.getByRole('region', {name: '核心指标'});
    await expect(kpis.getByText('当前总量', {exact: true})).toHaveCount(0);
    for (const [label, value, unit] of [['项目总数', '12', '个'], ['资源总量', '44', '项'], ['已发布版本', '10', '个']]) {
        const card = kpis.locator('article').filter({has: page.getByRole('heading', {name: label, exact: true})});
        await expect(card.locator('h2 svg')).toHaveCount(1);
        await expect(card.locator('strong').first()).toHaveText(value);
        await expect(card.getByText(unit, {exact: true})).toBeVisible();
    }
    const activity = kpis.locator('article').filter({has: page.getByRole('heading', {name: '近一年更新', exact: true})});
    await expect(activity.locator('strong')).toHaveText('15');
    await expect(activityHeatmap(page).getByRole('row')).toHaveCount(7);
    await expect(activityHeatmap(page).getByRole('gridcell')).toHaveCount(365);
    await expect(activityHeatmap(page).locator('[data-activity-day]:not([data-count="0"])')).toHaveCount(11);
    await expect(page.getByLabel('资源总量 44 项')).toBeVisible();
    await expect(resourceRing(page).locator('circle[data-resource]')).toHaveCount(8);
    await expect(resourceRing(page).locator('circle[data-resource="databases"] title')).toHaveText('数据库 · 8 项 · 18.2%');
    for (const [name, count] of [['字体', '2'], ['视频', '3'], ['3D 模型', '4'], ['动态脚本', '5'], ['AI模型', '6'], ['服务器组件', '7'], ['数据库', '8'], ['API', '9']]) {
        await expect(page.getByRole('button', {name: `查看 ${name}`, exact: true})).toContainText(count);
    }
    const updates = page.locator('button[data-type]');
    await expect(updates).toHaveCount(5);
    await expect(updates.nth(0)).toContainText('最新发布');
    await expect(updates.nth(1)).toContainText('已停用发布');
    const rows = page.locator('table tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(0)).toContainText('最新发布');
    await expect(rows.nth(0)).toContainText('发布说明');
    await expect(rows.nth(0)).toContainText('30 天');
    await expect(rows.nth(0)).toContainText('已发布');
    await expect(rows.nth(1)).toContainText('已停用');
    await expect(rows.nth(2)).toContainText('—');
    await expect(page.getByText('超出展示数量')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('空数据时显示空状态和零值', async ({page}, testInfo) => {
    const empty = Object.fromEntries(Object.keys(sampleData()).map((key) => [key, {total: 0, records: []}]));
    await prepareDashboard(page, {data: empty, role: 'ROLE_USER'});
    await loaded(page);
    const activity = page.locator('article').filter({has: activityHeatmap(page)});
    await expect(activity.locator('strong')).toHaveText('0');
    await expect(activityHeatmap(page).locator('[data-count="0"]')).toHaveCount(365);
    await expect(page.getByLabel('资源总量 0 项')).toBeVisible();
    await expect(page.getByText('暂无资源', {exact: true})).toBeVisible();
    await expect(resourceRing(page).locator('circle')).toHaveCount(1);
    await expect(resourceRing(page).locator('circle[data-resource]')).toHaveCount(0);
    const resourceCard = page.locator('article').filter({has: resourceRing(page)});
    await resourceCard.screenshot({path: testInfo.outputPath('resource-donut-empty.png'), animations: 'disabled'});
    await expect(page.getByText('暂无最近更新')).toBeVisible();
    await expect(page.getByText('暂无发布记录')).toBeVisible();
    await expect(page.locator('button[data-type]')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('部分接口失败后保留其他数据，重新加载可恢复', async ({page}) => {
    let failDatabase = true;
    let databaseRequests = 0;
    await prepareDashboard(page, {role: 'ROLE_USER', handler: async (route, path) => {
        if (path !== '/api/commonDatabase/pageList') return false;
        databaseRequests++;
        if (!failDatabase) return false;
        await route.fulfill({json: {code: 500, msg: '测试接口失败', data: null}});
        return true;
    }});
    await loaded(page);
    await expect(dashboard(page).getByRole('alert')).toContainText('部分数据加载失败');
    await expect(page.getByLabel('资源总量 36 项')).toBeVisible();
    await expect(resourceRing(page).locator('circle[data-resource="databases"]')).toHaveCount(0);
    const serviceResources = page.getByRole('button', {name: /^查看 (AI模型|服务器组件|数据库|API)$/});
    await expect(serviceResources.last()).toHaveAccessibleName('查看 数据库');
    await expect(serviceResources.last()).toHaveAttribute('data-empty', 'true');
    failDatabase = false;
    await page.getByRole('button', {name: '重新加载'}).click();
    await expect(dashboard(page).getByRole('alert')).toHaveCount(0);
    await loaded(page);
    await expect(page.getByLabel('资源总量 44 项')).toBeVisible();
    await expect(resourceRing(page).locator('circle[data-resource="databases"]')).toHaveCount(1);
    expect(databaseRequests).toBe(2);
});

test('插件安装列表读取失败后保留资源统计并可重试', async ({page}) => {
    let failPlugins = true;
    await prepareDashboard(page, {handler: async (route, path) => {
        if (path !== pluginListPath || !failPlugins) return false;
        await route.fulfill({json: {code: 500, msg: '测试插件列表失败', data: null}});
        return true;
    }});
    await loaded(page);
    await expect(dashboard(page).getByRole('alert')).toContainText('部分数据加载失败');
    await expect(page.getByLabel('资源总量 44 项')).toBeVisible();
    const legend = page.getByRole('button', {name: '查看 插件', exact: true});
    await expect(legend.locator('strong')).toHaveText('—');
    const segment = resourceRing(page).locator('circle[data-resource="plugins"]');
    await expect(segment).toHaveCount(0);

    failPlugins = false;
    await page.getByRole('button', {name: '重新加载'}).click();
    await loaded(page);
    await expect(dashboard(page).getByRole('alert')).toHaveCount(0);
    await expect(legend.locator('strong')).toHaveText('0');
    await expect(legend.getByText('0%', {exact: true})).toBeVisible();
    await expect(page.getByLabel('资源总量 44 项')).toBeVisible();
    await expect(segment).toHaveCount(0);
});

test('请求未完成时显示加载状态', async ({page}) => {
    let release!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    try {
        await prepareDashboard(page, {handler: async (route, path) => {
            if (path !== '/api/project/pageList') return false;
            await wait;
            await route.fulfill({json: {code: 200, msg: '成功', data: sampleData()[path]}});
            return true;
        }});
        await expect(dashboard(page)).toHaveAttribute('aria-busy', 'true');
        await expect(page.getByRole('status').filter({hasText: '正在加载数据'})).toHaveCount(2);
    } finally {
        release();
    }
    await loaded(page);
    await expect(page.getByRole('status').filter({hasText: '正在加载数据'})).toHaveCount(0);
});

test('十个数据接口均携带登录凭据和分页参数', async ({page}) => {
    const requests: Record<string, {body: unknown; authorization?: string}> = {};
    const paths = Object.keys(sampleData());
    await prepareDashboard(page, {handler: async (route, path) => {
        if (paths.includes(path)) requests[path] = {body: route.request().postDataJSON(), authorization: route.request().headers().authorization};
        return false;
    }});
    await loaded(page);
    expect(Object.keys(requests).sort()).toEqual(paths.sort());
    for (const request of Object.values(requests)) {
        expect(request.body).toEqual({current: 1, size: 50});
        expect(request.authorization).toBe('Bearer test-token');
    }
});

test('应用停用时取消控制台的统计请求', async ({page}) => {
    const statsEndpoints = ['/api/project/pageList', pluginListPath];
    const sent = Promise.all(statsEndpoints.map(path =>
        page.waitForRequest(request => new URL(request.url()).pathname === path)));
    await prepareDashboard(page, {handler: async (_route, path) => statsEndpoints.includes(path)});
    const requests = await sent;
    const failed = Promise.all(requests.map(request =>
        page.waitForEvent('requestfailed', {predicate: candidate => candidate === request})));

    await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        await (await startApplication()).stop();
    });

    expect((await failed).map(request => request.failure()?.errorText)).toEqual(['net::ERR_ABORTED', 'net::ERR_ABORTED']);
    await expect(dashboard(page)).toHaveCount(0);
});

test('所有资源入口跳转到对应管理页面', async ({page}) => {
    await prepareDashboard(page);
    for (const [label, path] of [
        ['字体', '/home/font'], ['视频', '/home/videoResource'], ['3D 模型', '/home/modelResource'],
        ['动态脚本', '/home/dynamicScript'], ['AI模型', '/home/aiModel'],
        ['服务器组件', '/home/remoteComponent'], ['数据库', '/home/database'], ['API', '/home/api'],
    ]) {
        await loaded(page);
        await page.getByRole('button', {name: `查看 ${label}`, exact: true}).click();
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await page.goto('/home/console');
    }
});

test('最近更新、查看全部和发布记录操作跳转正确', async ({page}) => {
    await prepareDashboard(page);
    await loaded(page);
    await page.locator('button[data-type="api"]').click();
    await expect(page).toHaveURL(/\/home\/api$/);
    await page.goto('/home/console');
    await loaded(page);
    await page.getByRole('button', {name: '查看全部'}).first().click();
    await expect(page).toHaveURL(/\/home\/server$/);
    await page.goto('/home/console');
    await loaded(page);
    await page.getByRole('button', {name: '查看全部'}).last().click();
    await expect(page).toHaveURL(/\/home\/releaseManagement$/);
    await page.goto('/home/console');
    await loaded(page);
    await page.locator('table tbody tr').first().getByRole('button', {name: '查看', exact: true}).click();
    await expect(page).toHaveURL(/\/home\/releaseManagement$/);
});

test('每种最近更新都跳转到对应管理页面', async ({page}) => {
    const data = Object.fromEntries(Object.keys(sampleData()).map((key) => [key, {total: 0, records: []}])) as DashboardData;
    const cases = [
        ['/api/project/pageList', 'project', '/home/server'],
        ['/api/font/pageList', 'font', '/home/font'],
        ['/api/video/page', 'video', '/home/videoResource'],
        ['/api/model/page', 'model', '/home/modelResource'],
        ['/api/dynamicScript/pageList', 'script', '/home/dynamicScript'],
        ['/api/aiModel/pageList', 'ai-model', '/home/aiModel'],
        ['/api/remote/component/pageList', 'remote-component', '/home/remoteComponent'],
        ['/api/commonDatabase/pageList', 'database', '/home/database'],
        ['/api/commonApi/pageList', 'api', '/home/api'],
        ['/api/release/pageList', 'release', '/home/releaseManagement'],
    ];
    data[cases[0][0]] = {total: 1, records: [{id: 'activity', name: '测试更新', updateTime: day(0)}]};
    await prepareDashboard(page, {data});
    for (let i = 0; i < cases.length; i++) {
        const [api, type, target] = cases[i];
        if (i > 0) {
            data[cases[i - 1][0]] = {total: 0, records: []};
            data[api] = {total: 1, records: [{id: 'activity', name: '测试更新', updateTime: day(0)}]};
            await page.goto('/home/console');
        }
        await loaded(page);
        await page.locator(`button[data-type="${type}"]`).click();
        await expect(page).toHaveURL(new RegExp(`${target}$`));
    }
});

test('无效更新时间应回退显示有效的创建时间', async ({page}) => {
    const data = sampleData();
    data['/api/commonDatabase/pageList'].records = [{id: 'fallback', name: '时间回退示例', updateTime: 'invalid', createTime: day(0)}];
    data['/api/release/pageList'].records.unshift({id: 'fallback-release', name: '发布时间回退示例', updateTime: 'invalid', createTime: day(0)});
    await prepareDashboard(page, {data});
    await loaded(page);
    const [year, month, date] = day(0);
    const expectedTime = `${year}/${month}/${date} 00:00`;
    const activity = page.locator('button[data-type="database"]').filter({hasText: '时间回退示例'});
    await expect(activity).toBeVisible();
    await expect(activity.locator('time')).toHaveText(expectedTime);
    await expect(page.locator('table tbody tr').filter({hasText: '发布时间回退示例'})).toContainText(expectedTime);
});

test('普通用户同样加载 AI 模型并可进入管理页面', async ({page}) => {
    let requestBody: unknown;
    let pluginRequests = 0;
    await prepareDashboard(page, {role: 'ROLE_USER', handler: async (route, path) => {
        if (path === '/api/aiModel/pageList') requestBody = route.request().postDataJSON();
        if (path === pluginListPath) pluginRequests++;
        return false;
    }});
    await loaded(page);
    expect(requestBody).toEqual({current: 1, size: 50});
    await expect(page.getByLabel('资源总量 44 项')).toBeVisible();
    await expect(page.getByRole('button', {name: '查看 插件', exact: true})).toHaveCount(0);
    expect(pluginRequests).toBe(0);
    await page.getByRole('button', {name: '查看 AI模型'}).click();
    await expect(page).toHaveURL(/\/home\/aiModel$/);
});

test('插件环图只统计安装记录，与管理页的脚手架安装筛选一致', async ({page}, testInfo) => {
    await page.setViewportSize({width: 1680, height: 928});
    await page.emulateMedia({reducedMotion: 'reduce'});
    const sent = page.waitForRequest(request => new URL(request.url()).pathname === pluginListPath);
    await prepareDashboard(page, {installedPlugins: sampleInstalledPlugins});
    await loaded(page);
    const request = await sent;
    expect(request.method()).toBe('GET');
    expect(request.headers().authorization).toBe('Bearer test-token');

    const pluginCount = sampleInstalledPlugins.length;
    const resourceTotal = 44 + pluginCount;
    const share = Math.round(pluginCount / resourceTotal * 1000) / 10;
    const legend = page.getByRole('button', {name: '查看 插件', exact: true});
    await expect(legend.locator('strong')).toHaveText(String(pluginCount));
    await expect(legend.getByText(`${share}%`, {exact: true})).toBeVisible();
    await expect(legend).not.toContainText(/内置|外部安装/);
    await expect(page.getByLabel(`资源总量 ${resourceTotal} 项`)).toBeVisible();
    await expect(page.getByRole('region', {name: '核心指标'}).locator('article').filter({
        has: page.getByRole('heading', {name: '资源总量', exact: true}),
    }).locator('strong')).toHaveText(String(resourceTotal));
    const ring = resourceRing(page);
    await expect(ring.locator('circle[data-resource="plugins"] title')).toHaveText(
        `插件 · ${pluginCount} 项 · ${share}%`
    );
    const resourceCard = page.locator('article').filter({has: ring});
    await resourceCard.screenshot({path: testInfo.outputPath('resource-donut-plugins.png'), animations: 'disabled'});
    await page.screenshot({path: testInfo.outputPath('console-plugin-count.png'), animations: 'disabled'});

    await legend.click();
    await expect(page).toHaveURL(/\/home\/plugins$/);
    await page.getByLabel('来源', {exact: true}).click();
    await page.getByRole('option', {name: '脚手架安装', exact: true}).click();
    const installedRows = page.getByRole('table').locator('tbody').getByRole('row');
    await expect(installedRows).toHaveCount(pluginCount);
    const disabledPlugin = installedRows.filter({has: page.getByRole('button', {name: '示例图表', exact: true})});
    await expect(disabledPlugin).toContainText('已停用');
});

test('新建项目可取消，填写后提交画布尺寸并打开设计器', async ({page}) => {
    let submitted: Record<string, unknown> | undefined;
    await prepareDashboard(page, {handler: async (route, path) => {
        if (path !== '/api/project/create') return false;
        submitted = route.request().postDataJSON();
        await route.fulfill({json: {code: 200, msg: '成功', data: '101'}});
        return true;
    }});
    await loaded(page);
    await page.getByRole('button', {name: '新建项目', exact: true}).click();
    const dialog = page.locator('.new-project-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', {name: '取消'}).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', {name: '新建项目', exact: true}).click();
    await dialog.getByPlaceholder('请输入项目名称').fill('浏览器测试项目');
    await dialog.getByPlaceholder('项目简要描述...').fill('项目测试说明');
    const dimensions = dialog.locator('.dimension-field input');
    await dimensions.nth(0).fill('1280');
    await dimensions.nth(1).fill('720');
    await dialog.getByRole('button', {name: '创建项目'}).click();
    await expect(page).toHaveURL('/designer?id=101');
    expect(submitted).toEqual({name: '浏览器测试项目', des: '项目测试说明', dataJson: JSON.stringify({canvasManager: {width: 1280, height: 720}})});
});

test('项目创建失败时留在控制台并提示错误', async ({page}) => {
    await prepareDashboard(page, {handler: async (route, path) => {
        if (path !== '/api/project/create') return false;
        await route.fulfill({json: {code: 200, msg: '成功', data: ''}});
        return true;
    }});
    await loaded(page);
    await page.getByRole('button', {name: '新建项目', exact: true}).click();
    await page.locator('.new-project-dialog').getByRole('button', {name: '创建项目'}).click();
    await expect(page.getByText('创建失败', {exact: true})).toBeVisible();
    await expect(page.locator('.new-project-dialog')).toBeVisible();
    await expect(page).toHaveURL(/\/home\/console$/);
});

test('新建项目防止重复提交，并支持键盘打开和取消', async ({page}) => {
    let createCount = 0;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    await prepareDashboard(page, {handler: async (route, path) => {
        if (path !== '/api/project/create') return false;
        createCount++;
        await pending;
        await route.fulfill({json: {code: 200, msg: '成功', data: '101'}});
        return true;
    }});
    await loaded(page);
    const open = page.getByRole('button', {name: '新建项目', exact: true});
    await open.focus();
    await page.keyboard.press('Enter');
    const dialog = page.locator('.new-project-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', {name: '取消'}).focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await open.click();
    try {
        await dialog.getByRole('button', {name: '创建项目'}).dblclick();
        await expect.poll(() => createCount).toBe(1);
    } finally {
        release();
    }
    await expect(page).toHaveURL('/designer?id=101');
    expect(createCount).toBe(1);
});

test('离开控制台后，已提交的新建项目完成时不把用户拉回设计器', async ({page}) => {
    const createEndpoint = '/api/project/create';
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await prepareDashboard(page, {handler: async (route, path) => {
        if (path !== createEndpoint) return false;
        await pending;
        await route.fulfill({json: {code: 200, msg: '成功', data: '101'}});
        return true;
    }});
    await loaded(page);
    await page.getByRole('button', {name: '新建项目', exact: true}).click();
    const sent = page.waitForRequest(request => new URL(request.url()).pathname === createEndpoint);
    const response = page.waitForResponse(result => new URL(result.url()).pathname === createEndpoint);
    try {
        await page.locator('.new-project-dialog').getByRole('button', {name: '创建项目'}).click();
        await sent;
        await page.evaluate(async () => {
            const appModule = '/src/bootstrap/startApplication.ts';
            const {startApplication} = await import(/* @vite-ignore */ appModule);
            await (await startApplication()).get('router').navigate('/home/server');
        });
        await expect(dashboard(page)).toHaveCount(0);
        await expect(page.locator('.new-project-dialog')).toBeHidden();
    } finally {
        release();
    }
    expect(await (await response).finished()).toBeNull();
    await expect(page).toHaveURL('/home/server');
    await expect(page.locator('.new-project-dialog')).toBeHidden();
});

test('窄屏可横向查看热力图和发布表格并打开新建项目表单', async ({page}, testInfo) => {
    await page.setViewportSize({width: 390, height: 844});
    await prepareDashboard(page);
    await loaded(page);
    const chart = activityHeatmap(page);
    await chart.locator('xpath=../..').hover();
    await page.mouse.wheel(-300, 0);
    await expect(chart.locator('[data-activity-day="0"]')).toBeInViewport({ratio: 1});

    const table = page.locator('table');
    const scrollArea = table.locator('..');
    const sizes = await scrollArea.evaluate((element) => ({client: element.clientWidth, scroll: element.scrollWidth}));
    expect(sizes.scroll).toBeGreaterThan(sizes.client);
    await scrollArea.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
    await expect.poll(() => scrollArea.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await table.locator('tbody tr').first().getByRole('button', {name: '查看', exact: true}).click();
    await expect(page).toHaveURL(/\/home\/releaseManagement$/);
    await page.goto('/home/console');
    await loaded(page);
    await page.getByRole('button', {name: '新建项目', exact: true}).click();
    const dialog = page.locator('.new-project-dialog');
    await dialog.getByPlaceholder('请输入项目名称').fill('窄屏测试');
    await expect(dialog.getByPlaceholder('请输入项目名称')).toHaveValue('窄屏测试');
    const screenshot = testInfo.outputPath('console-390-dialog.png');
    await page.screenshot({path: screenshot, animations: 'disabled'});
    await testInfo.attach('console-390-dialog', {path: screenshot, contentType: 'image/png'});
    await dialog.getByRole('button', {name: '取消'}).click();
    await expect(dialog).toBeHidden();
});

for (const [width, stacked] of [[1920, false], [1200, false], [700, true], [390, true]] as const) {
    test(`${width}px 布局、关键内容与横向溢出`, async ({page}, testInfo) => {
        await page.setViewportSize({width, height: 900});
        await page.emulateMedia({reducedMotion: 'reduce'});
        await prepareDashboard(page);
        await loaded(page);
        const resourceTotal = '44';
        const grid = page.getByRole('region', {name: '核心指标'});
        const cards = grid.locator('article');
        await expect(cards).toHaveCount(4);
        for (const [index, value] of ['12', resourceTotal, '10', '15'].entries()) {
            await expect(cards.nth(index).locator('strong').first()).toHaveText(value);
        }
        const [lastTotalBox, activityBox] = await Promise.all([cards.nth(2).boundingBox(), cards.last().boundingBox()]);
        if (!lastTotalBox || !activityBox) throw new Error('统计分组应可见');
        if (stacked) expect(activityBox.y).toBeGreaterThanOrEqual(lastTotalBox.y + lastTotalBox.height - 1);
        else expect(activityBox.x).toBeGreaterThanOrEqual(lastTotalBox.x + lastTotalBox.width - 1);
        const chart = activityHeatmap(page);
        const chartViewport = chart.locator('xpath=../..');
        await expect(chartViewport).toHaveCSS('scrollbar-width', 'none');
        await expect(chart.locator('[data-activity-day="364"]')).toBeInViewport({ratio: 1});
        await expect(page.getByRole('heading', {name: '资源概览'})).toBeVisible();
        const [ringBox, totalBox] = await Promise.all([
            resourceRing(page).boundingBox(),
            page.getByLabel(`资源总量 ${resourceTotal} 项`).boundingBox(),
        ]);
        if (!ringBox || !totalBox) throw new Error('资源环图及总量应可见');
        expect(Math.abs(ringBox.width - ringBox.height)).toBeLessThan(1);
        expect(Math.abs(ringBox.x + ringBox.width / 2 - (totalBox.x + totalBox.width / 2))).toBeLessThan(1);
        expect(Math.abs(ringBox.y + ringBox.height / 2 - (totalBox.y + totalBox.height / 2))).toBeLessThan(1);
        await expect(page.getByRole('heading', {name: '最近更新'})).toBeVisible();
        await expect(page.getByRole('heading', {name: '最近发布'})).toBeVisible();
        const sizes = await dashboard(page).evaluate((element) => ({client: element.clientWidth, scroll: element.scrollWidth}));
        expect(sizes.scroll).toBeLessThanOrEqual(sizes.client + 1);
        const screenshot = testInfo.outputPath(`console-${width}.png`);
        await page.screenshot({path: screenshot});
        await testInfo.attach(`console-${width}`, {path: screenshot, contentType: 'image/png'});
        await page.locator('.home-route').evaluate((element) => { element.scrollTop = element.scrollHeight; });
        const bottomScreenshot = testInfo.outputPath(`console-${width}-bottom.png`);
        await page.screenshot({path: bottomScreenshot});
        await testInfo.attach(`console-${width}-bottom`, {path: bottomScreenshot, contentType: 'image/png'});
    });
}

test.describe('控制台视觉基线', () => {
    test.use({timezoneId: 'Asia/Shanghai'});

    test('Chromium 1440px 截图与基线一致', async ({page}, testInfo) => {
        await page.setViewportSize({width: 1440, height: 900});
        await page.emulateMedia({reducedMotion: 'reduce'});
        await page.clock.setFixedTime(new Date('2026-11-06T04:00:00Z'));
        const data = sampleData((daysAgo) => {
            const date = new Date(Date.UTC(2026, 10, 6 - daysAgo));
            return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), 0, 0, 0];
        });
        await prepareDashboard(page, {data, installedPlugins: sampleInstalledPlugins});
        await loaded(page);
        const resourceTotal = String(44 + sampleInstalledPlugins.length);
        const cards = page.getByRole('region', {name: '核心指标'}).locator('article');
        for (const [index, value] of ['12', resourceTotal, '10', '15'].entries()) {
            await expect(cards.nth(index).locator('strong').first()).toHaveText(value);
        }
        const totalCards = cards.filter({has: page.getByRole('heading', {name: /^(项目总数|资源总量|已发布版本)$/})});
        const metricLayout = await totalCards.evaluateAll(elements => elements.map(card => {
            const bounds = card.getBoundingClientRect();
            const style = getComputedStyle(card);
            const label = card.querySelector('h2')!.getBoundingClientRect();
            const valueElement = card.querySelector('strong')!;
            const value = valueElement.getBoundingClientRect();
            const unit = valueElement.nextElementSibling!.getBoundingClientRect();
            return {
                titleLeftOffset: label.left - bounds.left - parseFloat(style.paddingLeft) - parseFloat(style.borderLeftWidth),
                titleTopOffset: label.top - bounds.top - parseFloat(style.paddingTop) - parseFloat(style.borderTopWidth),
                centerXOffset: value.left + value.width / 2 - (bounds.left + bounds.width / 2),
                centerYOffset: value.top + value.height / 2 - (bounds.top + bounds.height / 2),
                unitGap: unit.left - value.right,
                valueSize: parseFloat(getComputedStyle(valueElement).fontSize),
            };
        }));
        expect(metricLayout).toHaveLength(3);
        for (const metric of metricLayout) {
            expect(Math.abs(metric.titleLeftOffset)).toBeLessThan(1);
            expect(Math.abs(metric.titleTopOffset)).toBeLessThan(1);
            expect(Math.abs(metric.centerXOffset)).toBeLessThan(1);
            expect(Math.abs(metric.centerYOffset)).toBeLessThan(1);
            expect(metric.unitGap).toBeCloseTo(10, 1);
            expect(metric.valueSize).toBeGreaterThanOrEqual(44);
        }
        const resourceStyle = await page.locator('article').filter({has: resourceRing(page)}).evaluate(element => {
            const {backgroundColor, borderTopColor, borderRadius} = getComputedStyle(element);
            return {backgroundColor, borderTopColor, borderRadius};
        });
        const layout = await cards.evaluateAll(elements => elements.map(card => {
            const {left, right} = card.getBoundingClientRect();
            const {borderRadius, borderTopColor, backgroundColor, backgroundImage} = getComputedStyle(card);
            const iconColor = getComputedStyle(card.querySelector('h2 svg')!).color;
            const valueColor = getComputedStyle(card.querySelector('strong')!).color;
            return {left, right, borderRadius, borderTopColor, backgroundColor, backgroundImage, iconColor, valueColor};
        }));
        expect(layout).toHaveLength(4);
        for (const [index, card] of layout.entries()) {
            expect(card.borderRadius).toBe(resourceStyle.borderRadius);
            expect(card.backgroundImage).toBe('none');
            if (index > 0) expect(card.left - layout[index - 1].right).toBeCloseTo(16, 1);
        }
        const metrics = layout.slice(0, 3);
        for (const metric of metrics) {
            expect(metric.backgroundColor).toBe(resourceStyle.backgroundColor);
            expect(metric.borderTopColor).toBe(resourceStyle.borderTopColor);
            expect(metric.iconColor).not.toBe(layout[3].iconColor);
            expect(metric.valueColor).not.toBe(metric.iconColor);
        }
        expect(new Set(metrics.map(metric => metric.iconColor)).size).toBe(3);
        expect(new Set(metrics.map(metric => metric.valueColor)).size).toBe(3);
        await expect(page.getByRole('button', {name: '新建项目', exact: true})).toHaveCSS('color', 'rgb(255, 255, 255)');
        await expect(page.getByRole('table').getByRole('row').last()).toBeInViewport({ratio: 1});
        await expect(page).toHaveScreenshot('console-1440.png', {animations: 'disabled', maxDiffPixelRatio: 0.001});

        const videoLegend = page.getByRole('button', {name: '查看 视频', exact: true});
        const videoSegment = resourceRing(page).locator('circle[data-resource="videos"]');
        await videoLegend.focus();
        await expect(videoSegment).toHaveAttribute('data-highlighted', 'true');
        await videoLegend.blur();
        await expect(videoSegment).toHaveAttribute('data-highlighted', 'false');

        for (const [name, row] of [
            ['resource', videoLegend],
            ['updates', page.locator('button[data-type]').nth(1)],
        ] as const) {
            await row.hover();
            const hoverBox = await row.evaluate((button) => ({
                paddingLeft: parseFloat(getComputedStyle(button).paddingLeft),
                paddingRight: parseFloat(getComputedStyle(button).paddingRight),
                highlightColor: getComputedStyle(button, '::before').backgroundColor,
            }));
            expect(hoverBox.paddingLeft).toBeGreaterThan(0);
            expect(hoverBox.paddingRight).toBeGreaterThan(0);
            expect(hoverBox.highlightColor).not.toBe('rgba(0, 0, 0, 0)');
            if (name === 'resource') await expect(videoSegment).toHaveAttribute('data-highlighted', 'true');
            await page.screenshot({path: testInfo.outputPath(`console-1440-${name}-hover.png`), animations: 'disabled'});
        }

        const releaseRow = page.locator('table tbody tr').first();
        await releaseRow.hover();
        const releaseEdges = await releaseRow.evaluate((row) => {
            const cells = row.querySelectorAll('td');
            const first = getComputedStyle(cells[0]);
            const last = getComputedStyle(cells[cells.length - 1]);
            return {
                paddingLeft: parseFloat(first.paddingLeft),
                paddingRight: parseFloat(last.paddingRight),
                highlightColor: first.backgroundColor,
            };
        });
        expect(releaseEdges.paddingLeft).toBeGreaterThan(0);
        expect(releaseEdges.paddingRight).toBeGreaterThan(0);
        expect(releaseEdges.highlightColor).not.toBe('rgba(0, 0, 0, 0)');
        await page.screenshot({path: testInfo.outputPath('console-1440-releases-hover.png'), animations: 'disabled'});
    });

    test('热力图按本地日期统计 365 天并支持键盘按周切换', async ({page}) => {
        await page.clock.setFixedTime(new Date('2026-12-06T04:00:00Z'));
        await prepareDashboard(page, {data: {'/api/project/pageList': {total: 5, records: [
            {id: 'today', name: '今天', updateTime: [2026, 12, 6, 0, 0, 0]},
            {id: 'boundary', name: '年度边界', updateTime: [2025, 12, 7, 0, 0, 0]},
            {id: 'old', name: '更早项目', updateTime: [2025, 12, 6, 0, 0, 0]},
            {id: 'future', name: '未来时间', updateTime: [2026, 12, 7, 0, 0, 0]},
            {id: 'invalid', name: '无效时间', updateTime: 'invalid'},
        ]}}});
        await loaded(page);
        const chart = activityHeatmap(page);
        await expect(page.locator('article').filter({has: chart}).locator('strong')).toHaveText('2');
        await expect(chart.locator('[data-activity-day]:not([data-count="0"])')).toHaveCount(2);
        await expect(chart.locator('[data-activity-day="0"]')).toHaveAttribute('title', '2025/12/7 · 1 项更新');
        const today = chart.getByRole('gridcell', {name: '2026/12/6 · 1 项更新', exact: true});
        await expect(today).toHaveAttribute('tabindex', '0');
        await today.focus();
        await page.keyboard.press('ArrowLeft');
        await expect(chart.getByRole('gridcell', {name: '2026/11/29 · 0 项更新', exact: true})).toBeFocused();
        await page.keyboard.press('ArrowUp');
        await expect(chart.getByRole('gridcell', {name: '2026/11/28 · 0 项更新', exact: true})).toBeFocused();
    });

    test('低活动量的日历热力图保留零更新格并呈现不同强度', async ({page}, testInfo) => {
        await page.setViewportSize({width: 1680, height: 928});
        await page.emulateMedia({reducedMotion: 'reduce'});
        await page.clock.setFixedTime(new Date('2026-12-06T04:00:00Z'));
        const olderDate = [2026, 11, 5, 0, 0, 0];
        await prepareDashboard(page, {data: {
            '/api/project/pageList': {total: 6, records: [
                {id: 'p1', name: '示例看板', updateTime: [2026, 12, 4, 11, 23, 0]},
                {id: 'p2', name: '示例大屏', updateTime: [2026, 11, 28, 15, 25, 0]},
            ]},
            '/api/aiModel/pageList': {total: 2, records: [{id: 'a1', name: '示例模型', updateTime: olderDate}]},
            '/api/commonDatabase/pageList': {total: 2, records: [{id: 'd1', name: '示例数据库', updateTime: olderDate}]},
            '/api/commonApi/pageList': {total: 1, records: [{id: 'api1', name: '示例接口', updateTime: olderDate}]},
            '/api/release/pageList': {total: 2, records: [
                {id: 'r1', name: '看板发布', updateTime: olderDate, state: true, expirationDate: 1},
                {id: 'r2', name: '大屏发布', updateTime: olderDate, state: true},
            ]},
        }});
        await loaded(page);
        const kpis = page.getByRole('region', {name: '核心指标'});
        await expect(kpis.locator('article strong')).toHaveText(['6', '5', '2', '7']);
        await expect(kpis.getByRole('grid')).toHaveCount(1);
        const chart = activityHeatmap(page);
        await expect(chart.locator('[data-activity-day]:not([data-count="0"])')).toHaveCount(3);
        await expect(chart.getByRole('gridcell', {name: '2026/12/4 · 1 项更新', exact: true})).toHaveAttribute('data-level', '1');
        await expect(chart.getByRole('gridcell', {name: '2026/11/5 · 5 项更新', exact: true})).toHaveAttribute('data-level', '4');
        const ring = resourceRing(page);
        await expect(page.getByRole('button', {name: '查看 插件', exact: true}).locator('strong')).toHaveText('0');
        await expect(ring.locator('circle[data-resource] title')).toHaveText([
            'AI模型 · 2 项 · 40%',
            '数据库 · 2 项 · 40%',
            'API · 1 项 · 20%',
        ]);
        const resourceCard = page.locator('article').filter({has: ring});
        await resourceCard.screenshot({path: testInfo.outputPath('resource-donut-low-count.png'), animations: 'disabled'});
        await kpis.screenshot({path: testInfo.outputPath('console-kpi-heatmap.png'), animations: 'disabled'});
        await page.screenshot({path: testInfo.outputPath('console-low-activity.png'), animations: 'disabled'});

        const aiSegment = ring.locator('circle[data-resource="ai-models"]');
        const midpoint = await aiSegment.evaluate((segment) => {
            const circle = segment as SVGCircleElement;
            const angle = 0.4 * Math.PI;
            const point = new DOMPoint(
                circle.cx.baseVal.value + circle.r.baseVal.value * Math.cos(angle),
                circle.cy.baseVal.value + circle.r.baseVal.value * Math.sin(angle),
            ).matrixTransform(circle.getScreenCTM()!);
            return {x: point.x, y: point.y};
        });
        await page.mouse.move(midpoint.x, midpoint.y);
        await expect(page.getByRole('button', {name: '查看 AI模型', exact: true})).toHaveAttribute('data-highlighted', 'true');
    });
});
