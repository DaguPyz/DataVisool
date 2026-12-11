/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

const layerId = 'legacy-button';
const fontName = 'ButtonFixtureFont';
const fontUrl = '/fixture-assets/button-font.ttf';
const fontBytes = readFileSync(new URL('../../../测试资源/bea6c59f2bcb4a4e8e0bdb8a89c64e1f.ttf', import.meta.url));
const viewPath = '/src/plugins/components/base-button/View.tsx';
const panelPath = '/src/shared/designer/createStylePanel.tsx';
const config = {
    base: {id: layerId, name: '旧按钮', type: 'BaseButton'},
    style: {content: '旧按钮', fontSize: 17, backgroundColor: '#244466', color: '#ffffff', borderRadius: 0},
    filter: {enable: false, saturate: 1},
    data: {sourceType: 'static', value: ''},
    status: {pressed: {name: '已按下', config: {style: {content: '完成'}}}},
    legacyExtension: {values: [0, false, '旧字段']},
};
const project = {
    canvasManager: {width: 840, height: 480, adaptationType: 'none'},
    layerManager: {
        layerHeader: layerId, layerTail: layerId,
        layerConfigs: {
            [layerId]: {id: layerId, type: 'BaseButton', name: '旧按钮', x: 90, y: 70, width: 140, height: 45, order: 1},
        },
        elemConfigs: {[layerId]: config},
    },
};

async function mockProject(page: Page) {
    let stored = JSON.stringify(project);
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'button-fixture', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(`**${fontUrl}`, route => route.fulfill({contentType: 'font/ttf', body: fontBytes}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            data = {id: 'button-fixture', name: '旧按钮项目', dataJson: stored};
        } else if (pathname === '/api/project/update') {
            const request = route.request().postDataJSON();
            if (typeof request.dataJson === 'string') stored = request.dataJson;
            data = true;
        } else if (pathname === '/api/font/list') {
            data = [{name: fontName, url: fontUrl}];
        } else if (pathname.startsWith('/api/release/getReleaseInfo/')) {
            data = {encrypt: false};
        } else if (pathname === '/api/release/getReleaseData') {
            data = {name: '历史发布', dataJson: JSON.stringify({projectJson: JSON.stringify(project)})};
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
}

test.beforeEach(async ({page}) => mockProject(page));
test.setTimeout(60_000);

test('按钮插件按需加载，旧配置编辑保存后重开保留扩展字段和状态', async ({page}) => {
    const requested: string[] = [];
    page.on('request', request => requested.push(new URL(request.url()).pathname));
    await page.goto('/home/console');
    const registration = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const catalog = await app.get('designerCatalog').prepare();
        return {
            version: app.getPluginVersion('base-button'),
            type: catalog.getComponent('BaseButton')?.baseInfo.compKey,
            docType: catalog.getComponent('BaseButton')?.aiDocumentation?.componentType,
        };
    });
    expect(registration).toEqual({version: '0.1.0', type: 'BaseButton', docType: 'BaseButton'});
    expect(requested).not.toContain(viewPath);
    expect(requested).not.toContain(panelPath);

    await page.goto('/designer?id=button-fixture');
    const layer = page.locator(`#${layerId}`);
    const button = layer.locator('button');
    await expect(button).toHaveText('旧按钮', {timeout: 20_000});
    await expect(button).toHaveCSS('background-color', 'rgb(36, 68, 102)');
    await expect(button).toHaveCSS('border-radius', '0px');
    expect(requested).toContain(viewPath);
    expect(requested).not.toContain(panelPath);

    await layer.dblclick();
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '样式', exact: true}).click();
    const panel = page.locator('#datavisool-config-panel');
    const content = panel.getByLabel('内容', {exact: true}).getByRole('textbox');
    const basic = panel.getByRole('button', {name: '基础', exact: true});
    await expect(basic).toBeVisible();
    await basic.click();
    await expect(basic).toHaveAttribute('aria-expanded', 'true');
    await expect(content).toHaveValue('旧按钮');
    expect(requested).toContain(panelPath);

    await panel.getByLabel('字体', {exact: true}).getByRole('combobox').click();
    const fontOption = page.getByRole('option', {name: fontName, exact: true});
    await expect(fontOption).toBeVisible();
    await fontOption.click();
    await expect(button).toHaveCSS('font-family', fontName);
    await expect(basic).toHaveAttribute('aria-expanded', 'true');

    const fontSize = panel.getByLabel('字号', {exact: true});
    const number = fontSize.getByRole('spinbutton');
    const increase = fontSize.getByRole('button', {name: 'Increase value'});
    const accordionContentId = await basic.getAttribute('aria-controls');
    expect(accordionContentId).toBeTruthy();
    const expectFontSize = async (value: number) => {
        await expect(button).toHaveCSS('font-size', `${value}px`);
        await expect(number).toHaveValue(String(value));
        await expect(basic).toHaveAttribute('aria-expanded', 'true');
        await expect(basic).toHaveAttribute('aria-controls', accordionContentId!);
    };
    await increase.click();
    await expectFontSize(18);
    await increase.click();
    await expectFontSize(19);
    await page.getByRole('button', {name: '撤销', exact: true}).click();
    await expectFontSize(18);
    await page.getByRole('button', {name: '重做', exact: true}).click();
    await expectFontSize(19);

    await number.fill('');
    await expect(number).toHaveValue('');
    await expect(number).toBeFocused();
    await expect(basic).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', {name: '撤销', exact: true}).click();
    await expectFontSize(19);

    await panel.getByTitle('重置为默认状态').locator('svg').click();
    await expectFontSize(16);
    await page.getByRole('button', {name: '撤销', exact: true}).click();
    await expectFontSize(19);

    await content.fill('已修改按钮');
    await expect(content).toBeFocused();
    await expect(button).toHaveText('已修改按钮');
    await expect(button).toHaveCSS('font-family', fontName);
    await page.getByRole('button', {name: '撤销', exact: true}).click();
    await expect(button).toHaveText('旧按钮');
    await expect(content).toHaveValue('旧按钮');
    await page.getByRole('button', {name: '重做', exact: true}).click();
    await expect(button).toHaveText('已修改按钮');
    await expect(content).toHaveValue('已修改按钮');

    const saving = page.waitForRequest('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const saved = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded((await saving).postDataJSON().dataJson));
    expect(saved.layerManager.layerConfigs[layerId].type).toBe('BaseButton');
    expect(saved.layerManager.elemConfigs[layerId]).toEqual({
        ...config, style: {...config.style, content: '已修改按钮', fontFamily: fontName, fontSize: 19},
    });
    await page.reload();
    await expect(button).toHaveText('已修改按钮', {timeout: 20_000});
    await expect(button).toHaveCSS('font-family', fontName);
    await expect(button).toHaveCSS('font-size', '19px');

    await page.getByRole('button', {name: '组件库', exact: true}).click();
    const library = page.locator('.dl-component-list');
    await library.getByRole('button', {name: 'web元素', exact: true}).click();
    const entry = library.getByRole('button', {name: '按钮', exact: true});
    await expect(entry).toHaveCount(1);
    await entry.press('Enter');
    const newButton = page.locator('#designer-ds-content .base-button-component button').filter({hasText: /^按钮$/});
    await expect(newButton).toHaveCSS('background-color', 'rgb(253, 93, 147)');
    await expect(button).toHaveText('已修改按钮');
});

test('历史发布中的按钮点击沿用蓝图事件，停用后卸载并保留原配置', async ({page}) => {
    await page.goto(`/release/${Buffer.from('button-fixture').toString('base64')}`);
    const button = page.locator(`#${layerId} button`);
    await expect(button).toHaveText('旧按钮', {timeout: 20_000});
    await page.evaluate(() => {
        const executor = window.DATAVISOOL_ENV.currentManager.bpExecutor;
        const trigger = executor.triggerComponentEvent.bind(executor);
        executor.triggerComponentEvent = (id: string, name: string, value: unknown, index?: number) => {
            if (name === 'click') document.body.dataset.buttonClick = JSON.stringify({id, name, value, index});
            return trigger(id, name, value, index);
        };
    });
    await button.click();
    await expect(page.locator('body')).toHaveAttribute('data-button-click', JSON.stringify({id: layerId, name: 'click', value: config}));

    const result = await page.evaluate(async id => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        await app.stopPlugin('base-button');
        const catalog = await app.get('designerCatalog').prepare();
        return {
            hasComponent: Boolean(catalog.getComponent('BaseButton')),
            savedConfig: window.DATAVISOOL_ENV.currentManager.layerManager.readComponentConfig(id),
        };
    }, layerId);
    expect(result).toEqual({hasComponent: false, savedConfig: config});
    await expect(button).toHaveCount(0);
});

test('预览中停用按钮时丢弃仍在加载的视图', async ({page}) => {
    let releaseView!: () => void;
    const pendingView = new Promise<void>(resolve => { releaseView = resolve; });
    await page.route(url => url.pathname === viewPath, async route => {
        await pendingView;
        await route.continue();
    });
    const loading = page.waitForRequest(request => new URL(request.url()).pathname === viewPath);
    try {
        await page.goto('/preview?id=button-fixture');
        await loading;
        const returned = page.waitForResponse(response => new URL(response.url()).pathname === viewPath);
        await page.evaluate(async () => {
            const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
            await (await startApplication()).stopPlugin('base-button');
        });
        releaseView();
        await returned;
        await expect(page.locator('.datavisool-project-view')).toBeVisible();
        await expect(page.locator(`#${layerId} button`)).toHaveCount(0);
        expect(await page.evaluate(id => Boolean(window.DATAVISOOL_ENV.controllers[id]), layerId)).toBe(false);
    } finally {
        releaseView();
    }
});
