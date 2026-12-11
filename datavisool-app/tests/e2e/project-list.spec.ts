/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import {fileURLToPath} from 'node:url';

interface Project {
    id: string;
    name: string;
    des?: string;
    cover?: string;
    updateTime?: number[];
}

async function mockProjects(page: Page, projects: Project[]) {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'fixture-user', username: 'tester', name: '项目测试', token: 'project-test-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', async route => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (!path.startsWith('/api/')) return route.continue();
        let data: unknown = null;
        if (path.startsWith('/api/project/')) {
            expect(request.headers().authorization).toBe('Bearer project-test-token');
        }
        if (path === '/api/project/pageList') {
            const {current, size, searchValue = ''} = request.postDataJSON();
            const matches = projects.filter(project => project.name.includes(searchValue));
            data = {total: matches.length, records: matches.slice((current - 1) * size, current * size), current, size};
        } else if (path === '/api/project/update') {
            const {id, name} = request.postDataJSON();
            const project = projects.find(project => project.id === id);
            if (project) project.name = name;
            data = !!project;
        } else if (path.startsWith('/api/project/copy/')) {
            const project = projects.find(project => project.id === path.split('/').at(-1));
            if (project) projects.push({id: '100', name: `${project.name} - 副本`});
            data = project ? '100' : '';
        } else if (path.startsWith('/api/project/del/')) {
            const index = projects.findIndex(project => project.id === path.split('/').at(-1));
            if (index >= 0) projects.splice(index, 1);
            data = index >= 0;
        } else if (path === '/api/project/create') {
            data = '101';
        }
        await route.fulfill({json: {code: 200, msg: '', data}});
    });
}

const card = (page: Page, name: string) => page.getByRole('article', {name, exact: true});

async function operate(page: Page, name: string, operation: string) {
    await card(page, name).getByRole('button', {name: '更多操作', exact: true}).click();
    await page.getByRole('menuitem', {name: operation, exact: true}).click();
}

test('项目卡片直接预览、键盘编辑和双击进入编辑器', async ({page, context}) => {
    await mockProjects(page, [{id: '39', name: '导航示例'}]);
    await context.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({json: {code: 200, data: null}}));
    await page.goto('/home/server');

    const opened = context.waitForEvent('page');
    await card(page, '导航示例').getByRole('button', {name: '预览', exact: true}).click();
    const preview = await opened;
    await expect(preview).toHaveURL('/preview?id=39');
    expect(await preview.evaluate(() => window.opener === null)).toBe(true);
    await expect(page).toHaveURL('/home/server');
    await preview.close();

    await card(page, '导航示例').getByRole('button', {name: '编辑', exact: true}).press('Enter');
    await expect(page).toHaveURL('/designer?id=39');
    await page.goto('/home/server');
    await card(page, '导航示例').dblclick();
    await expect(page).toHaveURL('/designer?id=39');
});

test('工作台打开项目列表，搜索分页和删除后回退到有效页', async ({page}) => {
    await page.setViewportSize({width: 1280, height: 720});
    await mockProjects(page, Array.from({length: 7}, (_, i) => ({id: String(i + 1), name: `示例项目 ${i + 1}`})));
    await page.goto('/home');
    const menu = page.getByRole('menuitem', {name: '项目列表', exact: true});
    await menu.click();
    await expect(page).toHaveURL('/home/server');
    await expect(menu).toHaveAttribute('aria-current', 'page');

    const search = page.getByPlaceholder('搜索项目并回车');
    await search.fill('  示例项目  ');
    await search.press('Enter');
    await expect(page.locator('.project-list-item')).toHaveCount(6);
    await page.getByRole('button', {name: '下一页'}).click();
    await expect(card(page, '示例项目 7')).toBeVisible();
    await operate(page, '示例项目 7', '删除');
    await page.getByRole('dialog').getByRole('button', {name: '确认'}).click();
    await expect(page.locator('.project-list-item')).toHaveCount(6);
    await expect(card(page, '示例项目 7')).toHaveCount(0);
    await expect(page.locator('.project-list-total')).toHaveText('共 6 条');
    await expect(page.getByRole('navigation', {name: '分页'})).toHaveCount(0);
});

test('重命名、复制、新建和项目设置沿用现有请求与导航', async ({page}) => {
    await mockProjects(page, [{id: '9', name: '原项目'}]);
    await page.goto('/home/server');

    await operate(page, '原项目', '重命名');
    const input = page.locator('.project-rename-input input');
    await input.fill('改名项目');
    await input.press('Enter');
    await expect(card(page, '改名项目')).toBeVisible();

    await operate(page, '改名项目', '复制');
    await page.getByRole('dialog').getByRole('button', {name: '确认'}).click();
    await expect(card(page, '改名项目 - 副本')).toBeVisible();
    await operate(page, '改名项目 - 副本', '设置');
    await expect(page).toHaveURL('/home/projectSetting/100');
    await expect(page.locator('.setting-title')).toHaveText('项目设置 - 改名项目 - 副本');
    await page.goBack();
    await expect(page).toHaveURL('/home/server');

    await page.getByRole('button', {name: '新建项目', exact: true}).click();
    const dialog = page.locator('.new-project-dialog');
    await dialog.getByPlaceholder('请输入项目名称').fill('插件测试项目');
    const sent = page.waitForRequest(request => new URL(request.url()).pathname === '/api/project/create');
    await dialog.getByRole('button', {name: '创建项目'}).click();
    expect((await sent).postDataJSON()).toEqual({
        name: '插件测试项目', des: '', dataJson: JSON.stringify({canvasManager: {width: 1920, height: 1080}}),
    });
    await expect(page).toHaveURL('/designer?id=101');
});

test('新搜索取消旧请求并展示最新查询的结果', async ({page}) => {
    await mockProjects(page, [{id: '9', name: '目标项目'}, {id: '10', name: '其他项目'}]);
    const searchPath = '/api/project/pageList';
    await page.route(`**${searchPath}`, route => {
        if (route.request().postDataJSON().searchValue !== '旧查询') return route.fallback();
    });
    await page.goto('/home/server');
    await expect(card(page, '其他项目')).toBeVisible();
    const input = page.getByPlaceholder('搜索项目并回车');
    await input.fill('旧查询');
    const sent = page.waitForRequest(request => new URL(request.url()).pathname === searchPath
        && request.postDataJSON().searchValue === '旧查询');
    await input.press('Enter');
    const oldRequest = await sent;
    const failed = page.waitForEvent('requestfailed', {predicate: request => request === oldRequest});
    await input.fill('目标');
    await input.press('Enter');
    expect((await failed).failure()?.errorText).toBe('net::ERR_ABORTED');
    await expect(page.locator('.project-list-item')).toHaveCount(1);
    await expect(card(page, '目标项目')).toBeVisible();
});

test('窗口缩放重算完整行容量并保留当前搜索和可见项目', async ({page}) => {
    await page.setViewportSize({width: 1680, height: 928});
    const projects = Array.from({length: 25}, (_, index) => ({id: String(index + 1), name: `搜索项目 ${index + 1}`}));
    await mockProjects(page, [...projects, {id: '26', name: '其他项目'}]);
    await page.goto('/home/server');
    await expect(page.locator('.project-list-total')).toHaveText('共 26 条');

    const search = page.getByRole('textbox', {name: '搜索项目'});
    await search.fill('搜索项目');
    await search.press('Enter');
    await expect(page.locator('.datavisool-pagination-total')).toHaveText('第 1-12 条，共 25 条');
    await page.getByRole('button', {name: '下一页'}).click();
    await expect(page.locator('.datavisool-pagination-total')).toHaveText('第 13-24 条，共 25 条');

    await page.setViewportSize({width: 1440, height: 720});
    await expect(page.locator('.datavisool-pagination-total')).toHaveText('第 13-18 条，共 25 条');
    await expect(card(page, '搜索项目 13')).toBeVisible();

    await page.setViewportSize({width: 1440, height: 900});
    await expect(page.locator('.datavisool-pagination-total')).toHaveText('第 10-18 条，共 25 条');
    await expect(card(page, '搜索项目 13')).toBeVisible();

    await page.setViewportSize({width: 1680, height: 928});
    await expect(page.locator('.datavisool-pagination-total')).toHaveText('第 13-24 条，共 25 条');
    await expect(search).toHaveValue('搜索项目');
});

test('切换项目视图重算分页、保留搜索和当前项目，刷新后记住选择', async ({page}) => {
    await page.setViewportSize({width: 1280, height: 720});
    const matches = Array.from({length: 17}, (_, index) => ({id: String(index + 1), name: `筛选项目 ${index + 1}`}));
    await mockProjects(page, [...matches, {id: '18', name: '其他项目'}]);
    await page.goto('/home/server');

    const views = page.getByRole('group', {name: '项目视图'});
    const cardView = views.getByRole('button', {name: '卡片视图'});
    const listView = views.getByRole('button', {name: '列表视图'});
    const total = page.locator('.datavisool-pagination-total');
    await expect(cardView).toHaveAttribute('aria-pressed', 'true');
    const search = page.getByRole('textbox', {name: '搜索项目'});
    await search.fill('筛选项目');
    await search.press('Enter');
    await expect(total).toHaveText('第 1-6 条，共 17 条');
    await page.getByRole('button', {name: '下一页'}).click();
    await expect(total).toHaveText('第 7-12 条，共 17 条');

    await listView.click();
    await expect(listView).toHaveAttribute('aria-pressed', 'true');
    await expect(total).toHaveText('第 1-8 条，共 17 条');
    await expect(card(page, '筛选项目 7')).toBeVisible();
    await expect(search).toHaveValue('筛选项目');

    await cardView.click();
    await expect(total).toHaveText('第 7-12 条，共 17 条');
    await listView.click();
    await page.reload();
    await expect(listView).toHaveAttribute('aria-pressed', 'true');
    await expect(total).toHaveText('第 1-8 条，共 18 条');

    await operate(page, '筛选项目 7', '重命名');
    const input = page.getByRole('textbox', {name: '项目名称'});
    await input.fill('已改名项目');
    await input.press('Enter');
    await expect(card(page, '已改名项目')).toBeVisible();
});

for (const [width, height, columns, visibleCount] of [[1680, 928, 4, 8], [1440, 900, 3, 8], [768, 900, 2, 6], [390, 900, 1, 3]]) {
    test(`${width}px 项目网格按可视区分页且可读`, async ({page}, info) => {
        await page.setViewportSize({width, height});
        await page.emulateMedia({reducedMotion: 'reduce'});
        const projects = [
            {id: '1', name: '经营数据可视化工作台（联调版）', des: '门店经营指标与订单分析', cover: '/static/cover/project-list-analytics.webp', updateTime: [2026, 12, 4]},
            {id: '2', name: '实机演示', updateTime: [2026, 11, 28]},
            {id: '3', name: '三维地图联动验证', des: '园区地图、地标和设备联动', updateTime: [2026, 11, 8]},
            {id: '4', name: '销售运营仪表盘', cover: '/static/cover/project-list-example.webp', updateTime: [2026, 11, 8]},
            {id: '5', name: '信息看板发布验证', cover: '/static/cover/project-list-missing.webp', updateTime: [2026, 11, 5]},
            {id: '6', name: '园区访客与设备运行监控大屏', updateTime: [2026, 11, 5]},
            {id: '7', name: '库存周转看板', updateTime: [2026, 11, 4]},
            {id: '8', name: '部门数据汇总', updateTime: [2026, 11, 4]},
        ];
        await mockProjects(page, projects);
        await page.route('**/static/cover/project-list-analytics.webp', route => route.fulfill({
            path: fileURLToPath(new URL('../../src/plugins/project-list/assets/project-cover-analytics.webp', import.meta.url)),
        }));
        await page.route('**/static/cover/project-list-example.webp', route => route.fulfill({
            path: fileURLToPath(new URL('../../src/plugins/project-list/assets/project-cover-dashboard.webp', import.meta.url)),
        }));
        await page.route('**/static/cover/project-list-missing.webp', route => route.fulfill({status: 404}));
        await page.goto('/home/server');
        const cards = page.locator('.project-list-item');
        await expect(cards).toHaveCount(visibleCount);
        const visibleProjects = projects.slice(0, visibleCount);
        for (const project of visibleProjects.filter(project => project.cover && project.id !== '5')) {
            const item = card(page, project.name);
            const cover = item.locator('.project-item-cover img');
            await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
            await expect(cover).toHaveCSS('object-fit', 'cover');
            const fillsCard = await cover.evaluate(image => {
                const cardBounds = image.closest('article')!.getBoundingClientRect();
                const imageBounds = image.getBoundingClientRect();
                return Math.abs(cardBounds.left - imageBounds.left) <= 2
                    && Math.abs(cardBounds.top - imageBounds.top) <= 2
                    && Math.abs(cardBounds.right - imageBounds.right) <= 2
                    && Math.abs(cardBounds.bottom - imageBounds.bottom) <= 2;
            });
            expect(fillsCard).toBe(true);
            await expect(item.locator('.project-item-placeholder')).toHaveCount(0);
        }
        for (const project of visibleProjects.filter(project => project.id === '2' || project.id === '5')) {
            const item = card(page, project.name);
            await expect(item.locator('.project-item-placeholder svg')).toBeVisible();
            await expect(item.locator('.project-item-cover')).toHaveCount(0);
            await expect(item.locator('.project-description')).toHaveCount(0);
        }
        await expect(card(page, projects[0].name).locator('.project-description')).toHaveText('门店经营指标与订单分析');
        await expect(page.getByRole('navigation', {name: '分页'})).toHaveCount(visibleCount < projects.length ? 1 : 0);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const layout = await cards.evaluateAll((elements) => {
            const cardPositions = elements.map(element => element.getBoundingClientRect());
            const titlesFit = elements.every(element => {
                const title = element.querySelector('.project-name-content')!;
                const date = element.querySelector('.project-update-time')!;
                return title.scrollHeight <= title.clientHeight + 1
                    && title.getBoundingClientRect().bottom <= date.getBoundingClientRect().top;
            });
            const pageHeight = document.querySelector('.project-list-container')!.getBoundingClientRect().height;
            const viewport = document.querySelector('.project-list-viewport')!;
            return {
                columns: new Set(cardPositions.map(({x}) => Math.round(x))).size,
                rows: new Set(cardPositions.map(({y}) => Math.round(y))).size,
                titlesFit,
                fillsViewport: pageHeight >= innerHeight,
                horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
                verticalOverflow: viewport.scrollHeight > viewport.clientHeight + 1,
            };
        });
        expect(layout).toEqual({
            columns,
            rows: Math.ceil(visibleCount / columns),
            titlesFit: true,
            fillsViewport: true,
            horizontalOverflow: false,
            verticalOverflow: false,
        });
        const screenshot = info.outputPath(`project-list-${width}.png`);
        await page.screenshot({path: screenshot, animations: 'disabled'});
        if (width === 1440) {
            const more = card(page, projects[0].name).getByRole('button', {name: '更多操作', exact: true});
            await more.click();
            const menu = page.locator('.project-item-menu');
            await expect(menu.getByRole('menuitem')).toHaveText(['重命名', '复制', '设置', '删除']);
            await page.screenshot({path: info.outputPath('project-list-menu.png'), animations: 'disabled'});
            await page.keyboard.press('Escape');
        }

        await page.getByRole('button', {name: '列表视图'}).click();
        await expect(cards).toHaveCount(projects.length);
        const firstRow = card(page, projects[0].name);
        const thumbnail = firstRow.locator('.project-item-cover img');
        await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
        await expect(thumbnail).toHaveCSS('width', width === 390 ? '38px' : '48px');
        await expect(firstRow.getByRole('button', {name: '编辑', exact: true})).toBeVisible();
        await expect(firstRow.getByRole('button', {name: '预览', exact: true})).toBeVisible();
        await expect(card(page, projects[4].name).locator('.project-item-placeholder')).toBeVisible();
        expect(await cards.evaluateAll(elements => {
            const rows = elements.map(element => element.getBoundingClientRect());
            const viewport = document.querySelector('.project-list-viewport')!;
            return new Set(rows.map(row => row.x)).size === 1
                && new Set(rows.map(row => row.y)).size === rows.length
                && viewport.scrollWidth === viewport.clientWidth
                && viewport.scrollHeight === viewport.clientHeight;
        })).toBe(true);
        await page.screenshot({path: info.outputPath(`project-list-rows-${width}.png`), animations: 'disabled'});
        if (width === 390) {
            for (const narrowWidth of [390, 320]) {
                await page.setViewportSize({width: narrowWidth, height});
                expect(await firstRow.evaluate(row => {
                    const name = row.querySelector('.project-name-content')!;
                    const date = row.querySelector('.project-update-time')!;
                    const actions = row.querySelector('.project-item-actions')!;
                    return name.getBoundingClientRect().bottom <= actions.getBoundingClientRect().top
                        && date.getBoundingClientRect().right < actions.getBoundingClientRect().left
                        && date.scrollWidth <= date.clientWidth + 1;
                })).toBe(true);
            }
        }
    });
}
