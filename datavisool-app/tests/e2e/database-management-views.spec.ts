/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';

interface DataSource {
    id: string;
    name: string;
    type: string;
    des?: string;
    allowSqlScript?: boolean;
}

interface ListQuery {
    current: number;
    size: number;
    searchValue: string | null;
}

async function mockDataSources(page: Page, sources: DataSource[]) {
    const listQueries: ListQuery[] = [];
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'fixture-user', username: 'tester', name: '数据库测试', token: 'fixture-token', roles: ['ROLE_SYSTEM_ADMIN'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        let data: unknown = path === '/api/app-plugins/enabled' ? [] : null;
        if (path === '/api/commonDatabase/pageList') {
            const query = request.postDataJSON() as ListQuery;
            listQueries.push(query);
            const {current, size, searchValue} = query;
            const matches = sources.filter(source => !searchValue || source.name.includes(searchValue));
            data = {records: matches.slice((current - 1) * size, current * size), total: matches.length, current, size};
        } else if (path === '/api/commonDatabase/batchDel') {
            const ids = request.postDataJSON() as string[];
            sources = sources.filter(source => !ids.includes(source.id));
            data = true;
        } else if (path.startsWith('/api/commonDatabase/test/')) {
            data = true;
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    return listQueries;
}

const sourceCard = (page: Page, name: string) => page.getByRole('article').filter({has: page.getByRole('heading', {name, exact: true})});
const viewSwitch = (page: Page) => page.getByRole('group', {name: '数据库视图'});

test('切换数据库视图保留当前分页、搜索和勾选，刷新后记住选择', async ({page}) => {
    const sources = Array.from({length: 11}, (_, index) => ({id: String(index + 1), name: `报表连接 ${index + 1}`, type: 'MySQL'}));
    const listQueries = await mockDataSources(page, [...sources, {id: '12', name: '其他连接', type: 'Oracle'}]);
    await page.goto('/home/database');

    const cards = viewSwitch(page).getByRole('button', {name: '卡片视图'});
    const list = viewSwitch(page).getByRole('button', {name: '列表视图'});
    await expect(cards).toHaveAttribute('aria-pressed', 'true');
    await expect(list).toHaveText('');
    await expect(list).toHaveAttribute('title', '列表视图');

    const search = page.getByRole('textbox', {name: '搜索数据源名称/类型/描述'});
    await search.fill('  报表  ');
    await search.press('Enter');
    const pager = page.getByRole('navigation', {name: '分页'});
    await expect(pager).toContainText('第 1-10 条，共 11 条');
    await pager.getByRole('button', {name: '下一页'}).click();
    await expect(pager).toContainText('第 11-11 条，共 11 条');
    expect(listQueries.at(-1)).toEqual({current: 2, size: 10, searchValue: '报表'});

    const last = sourceCard(page, '报表连接 11');
    const checkbox = last.getByRole('checkbox', {name: '选择数据源 报表连接 11'});
    await checkbox.press('Space');
    await expect(checkbox).toBeChecked();
    const requestCount = listQueries.length;
    await list.press('Space');
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await expect(last).toBeVisible();
    await expect(last.getByRole('checkbox')).toBeChecked();
    await expect(pager).toContainText('第 11-11 条，共 11 条');
    await expect(search).toHaveValue('  报表  ');
    expect(listQueries).toHaveLength(requestCount);

    const testConnection = page.waitForRequest('**/api/commonDatabase/test/11');
    await last.getByRole('button', {name: '测试', exact: true}).click();
    expect((await testConnection).method()).toBe('GET');
    await expect(page.getByText('连接正常', {exact: true})).toBeVisible();

    const getConnection = page.waitForRequest('**/api/commonDatabase/get');
    await last.getByRole('button', {name: '编辑', exact: true}).click();
    expect((await getConnection).postDataJSON()).toMatchObject({id: '11'});
    await last.getByRole('button', {name: '复制', exact: true}).click();
    const confirmation = page.locator('.datavisool-global-modal-card');
    await expect(confirmation).toContainText('确定复制该数据库链接吗？');
    await confirmation.getByRole('button', {name: '取消', exact: true}).click();
    await expect(last.getByRole('checkbox')).toBeChecked();

    const header = page.locator('header').filter({has: page.getByRole('heading', {name: '数据源管理', exact: true})});
    await header.getByRole('button', {name: '删除', exact: true}).click();
    await expect(confirmation).toContainText('确定删除选中的数据库链接吗？');
    const deleted = page.waitForRequest('**/api/commonDatabase/batchDel');
    await confirmation.getByRole('button', {name: '确定', exact: true}).click();
    expect((await deleted).postDataJSON()).toEqual(['11']);
    await expect(page.getByRole('article')).toHaveCount(10);
    await expect(sourceCard(page, '其他连接')).toHaveCount(0);
    await expect(pager).toHaveCount(0);
    expect(listQueries.slice(-2)).toEqual([
        {current: 2, size: 10, searchValue: '报表'},
        {current: 1, size: 10, searchValue: '报表'},
    ]);

    await page.reload();
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await cards.click();
    await expect(cards).toHaveAttribute('aria-pressed', 'true');
});

test('数据库卡片与列表在桌面和窄屏保持可读，操作和数据库标识均可见', async ({page}, info) => {
    const sources = [
        {id: '1', name: '经营分析报表库', type: 'MySQL', des: '门店经营指标与订单明细', allowSqlScript: true},
        {id: '2', name: '仓储同步数据库', type: 'PostgreSQL'},
        {id: '3', name: '质量管理业务库', type: 'Oracle', des: '生产质量统计与检验结果'},
        {id: '4', name: '运营数据仓库', type: 'SQLServer'},
        {id: '5', name: '园区访客与设备运行监控数据源', type: 'postgresql', allowSqlScript: true},
        {id: '6', name: '工作台演示连接', type: 'mysql'},
        {id: '7', name: '临时联调数据源', type: 'Oracle'},
        {id: '8', name: '库存周转分析', type: 'mysql'},
    ];
    await mockDataSources(page, sources);
    await page.setViewportSize({width: 1440, height: 900});
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.goto('/home/database');
    const items = page.getByRole('article');
    await expect(items).toHaveCount(sources.length);
    await expect.poll(() => items.locator('img').evaluateAll(images =>
        images.length === 8 && images.every(image => (image as HTMLImageElement).naturalWidth > 0),
    )).toBe(true);
    await expect(items.first()).toContainText('SQL脚本');

    const list = viewSwitch(page).getByRole('button', {name: '列表视图'});
    const cards = viewSwitch(page).getByRole('button', {name: '卡片视图'});
    for (const [width, columns] of [[1440, 3], [768, 2], [390, 1], [320, 1]]) {
        await page.setViewportSize({width, height: 900});
        await cards.click();
        await expect(items.first().locator('..')).toHaveAttribute('data-view', 'cards');
        expect(await items.evaluateAll(rows => new Set(rows.map(row => Math.round(row.getBoundingClientRect().x))).size)).toBe(columns);
        if (width === 1440) await page.screenshot({path: info.outputPath('database-cards-1440.png')});

        await list.click();
        await expect(items.first().locator('..')).toHaveAttribute('data-view', 'list');
        expect(await items.evaluateAll(rows => new Set(rows.map(row => Math.round(row.getBoundingClientRect().x))).size)).toBe(1);
        for (const name of ['编辑', '复制', '测试', '删除']) {
            await expect(items.first().getByRole('button', {name, exact: true})).toBeVisible();
        }
        const layoutFits = await items.first().evaluate(row => {
            const body = row.closest('main')!;
            const rowBounds = row.getBoundingClientRect();
            return document.documentElement.scrollWidth <= innerWidth
                && body.scrollWidth <= body.clientWidth
                && Array.from(row.querySelectorAll('button')).every(button => {
                    const box = button.getBoundingClientRect();
                    return box.left >= rowBounds.left && box.right <= rowBounds.right;
                });
        });
        expect(layoutFits).toBe(true);
        await page.screenshot({path: info.outputPath(`database-list-${width}.png`)});
    }
});
