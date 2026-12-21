/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';

const projectData = {canvasManager: {width: 840, height: 480, adaptationType: 'none'}};
const remoteUrl = '/fixture-assets/catalog-category.js';
const remoteScript = `window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class extends window.DataVisoolSDK.AbstractDesignerDefinition {
    getBaseInfo() { return {compName: '分类测试组件', compKey: 'CatalogCategoryFixture', categorize: 'fixture', subCategorize: 'fixture-child'}; }
    getChartImg() { return null; }
    getCategorize() {
        window.__catalogCategoryReads = (window.__catalogCategoryReads || 0) + 1;
        return {key: 'fixture', name: '测试分类', icon: () => null};
    }
    getSubCategorize() { return {key: 'fixture-child', name: '测试子分类', parentKey: 'fixture'}; }
};`;

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'catalog-fixture', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route(`**${remoteUrl}`, route => route.fulfill({contentType: 'text/javascript', body: remoteScript}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            data = {id: pathname.split('/').at(-1), name: '组件目录项目', dataJson: JSON.stringify(projectData)};
        } else if (pathname === '/api/remote/component/list') {
            data = [{id: 'catalog-category', url: remoteUrl}];
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
});

async function openEditor(page: Page) {
    await page.goto('/designer?id=catalog-fixture');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 20_000});
}

test('公开运行时目录只提供元数据，配置工厂每次返回独立数据', async ({page}) => {
    await openEditor(page);

    const result = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const application = await startApplication();
        const catalog = await application.get('designerCatalog').prepare();
        const {categories, subCategories} = catalog.listCustomCategories();
        const oldCategoryName = categories[0]?.name;
        const categoryChanged = Reflect.set(categories[0], 'name', '被外部改写');
        const image = catalog.getComponent('BaseImage');
        if (!image) throw new Error('BaseImage is missing from the runtime catalog.');

        const documentation = image.aiDocumentation;
        if (!documentation) throw new Error('BaseImage AI documentation metadata is missing.');
        const documentBefore = JSON.stringify(documentation);
        const documentationChanged = Reflect.set(documentation, 'componentType', 'external-change');
        const documentInfoChanged = Reflect.set(documentation.componentInfo, 'componentName', 'external-change');
        const rereadDocumentation = catalog.getComponent('BaseImage')?.aiDocumentation;
        const metadataKeys = Object.keys(image).sort();
        const changed = Reflect.set(image.baseInfo, 'compName', '被外部改写');
        const rereadName = catalog.getComponent('BaseImage')?.baseInfo.compName;
        const first = catalog.createInitialConfig('BaseImage');
        const second = catalog.createInitialConfig('BaseImage');
        if (!first || !second) throw new Error('BaseImage initial config is missing.');
        const firstStyle = first.style as Record<string, unknown>;
        const secondStyle = second.style as Record<string, unknown>;
        firstStyle.localUrl = 'changed-only-in-first-copy';

        return {
            count: catalog.listComponents().length,
            categoryChanged,
            categoryNamePreserved: catalog.listCustomCategories().categories[0]?.name === oldCategoryName,
            categoryKeys: categories.map(({key}: {key: string}) => key),
            subCategoryKeys: subCategories.map(({key}: {key: string}) => key),
            metadataKeys,
            documentationChanged,
            documentInfoChanged,
            documentationType: documentation.componentType,
            documentationPreserved: JSON.stringify(rereadDocumentation) === documentBefore,
            documentationIsDetached: documentation !== rereadDocumentation && documentation.componentInfo !== rereadDocumentation?.componentInfo,
            changed,
            rereadName,
            initialConfigsAreIndependent: first !== second && secondStyle.localUrl !== 'changed-only-in-first-copy',
            hasDefinitionMethods: Object.keys(image).some(key => typeof (image as Record<string, unknown>)[key] === 'function'),
        };
    });

    expect(result.count).toBeGreaterThan(0);
    expect(result.categoryKeys).toEqual(['fixture']);
    expect(result.subCategoryKeys).toEqual(['fixture-child']);
    expect(result.categoryChanged).toBe(false);
    expect(result.categoryNamePreserved).toBe(true);
    expect(result.metadataKeys).toEqual(['aiDocumentation', 'baseInfo', 'chartImage', 'key']);
    expect(result.documentationChanged).toBe(false);
    expect(result.documentInfoChanged).toBe(false);
    expect(result.documentationType).toBe('BaseImage');
    expect(result.documentationPreserved).toBe(true);
    expect(result.documentationIsDetached).toBe(true);
    expect(result.changed).toBe(false);
    expect(result.rereadName).toBe('基础图片');
    expect(result.initialConfigsAreIndependent).toBe(true);
    expect(result.hasDefinitionMethods).toBe(false);
});

test('仅两款过时地图在组件库和搜索结果中显示提示，仍可插入', async ({page}) => {
    await openEditor(page);
    const notice = '该组件已过时，不再维护，将在未来版本中移除。';
    const library = page.getByRole('button', {name: '组件库', exact: true});
    await library.click();
    const panel = page.locator('.dl-component-list');
    await expect(panel.getByText('已过时', {exact: true})).toHaveCount(2);
    await panel.getByRole('button', {name: '地图', exact: true}).click();
    for (const [type, name] of [['AMap', '自定义高德地图'], ['MapLibreGis', 'GIS(MapLibre)']]) {
        const card = panel.locator(`[data-type="${type}"]`);
        await expect(card).toHaveAccessibleName(name);
        await expect(card).toHaveAttribute('title', notice);
        await expect(card.getByText('已过时')).toBeVisible();
        await expect(card).toBeEnabled();
    }
    await library.click();
    await library.focus();
    await page.keyboard.press('ControlOrMeta+KeyF');
    const search = page.getByPlaceholder('请输入图层名、组件名或组件 Key');
    for (const type of ['AMap', 'MapLibreGis']) {
        await search.fill(type);
        const result = page.locator('.search-layer-component-item').filter({hasText: type});
        await expect(result.getByText('已过时')).toBeVisible();
        await expect(result).toHaveAttribute('title', /不再维护，将在未来版本中移除/);
        await expect(result).toBeEnabled();
    }
    await page.locator('.search-layer-component-item').filter({hasText: 'MapLibreGis'}).click();
    await expect(page.locator('#designer-ds-content [data-type="MapLibreGis"]')).toBeVisible();
});

test('分类只在编辑器计算，组件库合并默认和自定义分类并响应登记变化', async ({page}) => {
    const classificationRequests: string[] = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (path.endsWith('/editor-component-library/ComponentCategorize.ts')) classificationRequests.push(path);
    });
    const categoryReads = () => page.evaluate(() => (window as Window & {__catalogCategoryReads?: number}).__catalogCategoryReads ?? 0);

    await page.goto('/home/console');
    await expect(page.getByRole('button', {name: '组件库', exact: true})).toHaveCount(0);
    await page.goto('/preview?id=catalog-fixture');
    await expect(page.locator('.datavisool-project-view')).toBeVisible({timeout: 20_000});
    await expect(page.locator(`script[src$="${remoteUrl}"]`)).toHaveCount(1);
    expect(await categoryReads()).toBe(0);
    expect(classificationRequests).toHaveLength(0);

    await openEditor(page);
    await expect.poll(categoryReads).toBeGreaterThan(0);
    expect(classificationRequests).toHaveLength(1);
    const panel = page.locator('.dl-component-list');
    await expect(panel).toHaveCount(0);
    await page.getByRole('button', {name: '组件库', exact: true}).click();
    await expect(panel.getByRole('button', {name: '图表', exact: true})).toBeVisible();
    await panel.getByRole('button', {name: '测试分类', exact: true}).click();
    await panel.getByRole('button', {name: '测试子分类', exact: true}).click();
    await expect(panel.locator('[data-type="CatalogCategoryFixture"]')).toBeVisible();

    await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const renderers = (await startApplication()).get('designerLayerRenderers');
        const register = (key: string, name: string) => renderers.register({
            definition: {
                getBaseInfo: () => ({compKey: key, compName: name, categorize: key}),
                getChartImg: () => null,
                getCategorize: () => ({key, name, icon: () => null}),
            },
            View: () => null,
        });
        const unregisterDynamic = register('dynamic-category', '动态分类');
        const unregisterDuplicate = register('chart', '重复的图表分类');
        Object.assign(window, {withdrawCatalogTestComponents: () => {
            unregisterDynamic();
            unregisterDuplicate();
        }});
    });
    const dynamic = panel.getByRole('button', {name: '动态分类', exact: true});
    await dynamic.click();
    await expect(panel.locator('[data-type="dynamic-category"]')).toBeVisible();
    await expect(panel.getByRole('button', {name: '重复的图表分类', exact: true})).toHaveCount(0);
    await page.evaluate(() => (window as Window & {withdrawCatalogTestComponents(): void}).withdrawCatalogTestComponents());
    await expect(dynamic).toHaveCount(0);
    await expect(panel.locator('[data-type="dynamic-category"]')).toHaveCount(0);
    await expect(panel.locator('.main-categories').getByRole('button', {name: '所有', exact: true})).toHaveAttribute('aria-pressed', 'true');
});
