/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

const projectId = 'historical-echarts';
const id = 'echarts-layer';
const viewPath = '/src/plugins/components/echarts/View.tsx';
const updatePanelPath = '/src/plugins/components/echarts/EChartsCustomDataUpdateConfig.tsx';
const initialCode = `function renderECharts(container, echarts, data) {
    const chart = echarts.init(container);
    chart.setOption({animation: false, xAxis: {type: 'category', data: ['A', 'B']},
        yAxis: {type: 'value'}, series: [{type: 'bar', data, itemStyle: {color: '#38a1ff'}}]});
    return chart;
}`;
const initialUpdateCode = 'function update(chart, data) { chart.setOption({series: [{data}]}); }';
const config = {
    base: {id, name: '历史 ECharts', type: 'ECharts'},
    style: {customCode: initialCode, customDataUpdateCode: initialUpdateCode},
    data: {sourceType: 'static', value: [10, 20]},
    legacyExtension: {values: [0, false, '旧字段']},
};
const project = {
    canvasManager: {width: 840, height: 480, adaptationType: 'none'},
    layerManager: {
        layerHeader: id, layerTail: id,
        layerConfigs: {[id]: {id, type: 'ECharts', name: config.base.name, x: 30, y: 30, width: 440, height: 280, order: 1}},
        elemConfigs: {[id]: config},
    },
};
const historicalBlueprint = {
    pageId: 'echarts-blueprint', pageName: '旧图表加载事件',
    bpNodeLayoutMap: {
        [id]: {id, type: 'BPLayerNode', position: {x: 0, y: 0}},
        popup: {id: 'popup', type: 'BPPopupBoxNode', position: {x: 220, y: 0}},
    },
    bpNodeConfigMap: {
        [id]: {id, type: 'BPLayerNode', name: config.base.name, enabled: true},
        popup: {id: 'popup', type: 'BPPopupBoxNode', name: '图表弹框', enabled: true, nodeId: id,
            title: '历史 ECharts 弹框', titleColor: '#ffffff', background: '#1f1f1f'},
    },
    bpAPMap: {[`${id}:loaded:1`]: ['popup:open:0']},
    bpAPLineMap: {},
    bpLines: {},
};

async function mockProject(page: Page) {
    let stored = JSON.stringify(project);
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'echarts-user', username: 'tester', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            data = {id: projectId, name: '旧 ECharts 项目', dataJson: stored};
        } else if (pathname === '/api/project/update') {
            stored = route.request().postDataJSON().dataJson;
            data = true;
        } else if (pathname.startsWith('/api/release/getReleaseInfo/')) {
            data = {encrypt: false};
        } else if (pathname === '/api/release/getReleaseData') {
            data = {name: '旧发布', dataJson: JSON.stringify({projectJson: JSON.stringify({...project, bluePrintManager: [historicalBlueprint]})})};
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
}

test('ECharts 按需挂载，旧项目保留自定义渲染、数据更新和蓝图弹框', async ({page}) => {
    test.setTimeout(80_000);
    await mockProject(page);
    const requested = new Set<string>();
    page.on('request', request => requested.add(new URL(request.url()).pathname));
    await page.goto('/home/console');
    const registered = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const catalog = await app.get('designerCatalog').prepare();
        return {version: app.getPluginVersion('echarts'), type: catalog.getComponent('ECharts')?.baseInfo.compKey};
    });
    expect(registered).toEqual({version: '0.1.0', type: 'ECharts'});
    expect(requested).not.toContain(viewPath);

    await page.goto(`/designer?id=${projectId}`);
    const layer = page.locator(`#${id}`);
    const canvas = layer.locator('canvas');
    await expect(canvas).toBeVisible({timeout: 25_000});
    expect(requested).toContain(viewPath);
    expect(requested).not.toContain(updatePanelPath);
    expect(await page.evaluate(layerId => {
        const instance = window.DATAVISOOL_ENV.currentManager.layerManager.controllers[layerId];
        return Object.getPrototypeOf(instance) === Object.prototype;
    }, id)).toBe(true);
    await layer.dblclick();
    const menu = page.locator('.datavisool-config-menu');
    const declaredKeys = ['custom', 'updateData', 'data'];
    await expect.poll(() => menu.getByRole('button').evaluateAll(
        (buttons, keys) => buttons.map(button => button.id).filter(key => keys.includes(key)), declaredKeys,
    )).toEqual(declaredKeys);
    await menu.getByRole('button', {name: '自定义', exact: true}).click();
    const panel = page.locator('#datavisool-config-panel');
    const editor = panel.locator('.CodeMirror').first();
    const newCode = initialCode.replace('#38a1ff', '#f4518b');
    await editor.evaluate((element, value) => (element as any).CodeMirror.setValue(value), newCode);
    const oldCanvas = await canvas.elementHandle();
    await panel.getByRole('button', {name: '刷新图表', exact: true}).click();
    await expect.poll(() => oldCanvas!.evaluate(node => node.isConnected)).toBe(false);
    await oldCanvas?.dispose();
    await expect(canvas).toBeVisible();
    const refreshedCanvas = await canvas.elementHandle();

    await menu.getByRole('button', {name: '数据更新', exact: true}).click();
    await expect(page.locator('#datavisool-config-panel[data-config-menu="updateData"] .CodeMirror').first()).toBeVisible();
    expect(requested).toContain(updatePanelPath);
    const newUpdateCode = `function update(chart, data) {
        chart.setOption({series: [{data}]});
        chart.getDom().dataset.lastEchartsData = JSON.stringify(data);
    }`;
    await editor.evaluate((element, value) => (element as any).CodeMirror.setValue(value), newUpdateCode);
    await panel.getByRole('button', {name: '保存自定义处理函数', exact: true}).click();
    expect(await refreshedCanvas!.evaluate(node => node.isConnected)).toBe(true);
    await refreshedCanvas?.dispose();

    const saving = page.waitForResponse('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const saved = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded((await saving).request().postDataJSON().dataJson));
    expect(saved.layerManager.layerConfigs[id].type).toBe('ECharts');
    expect(saved.layerManager.elemConfigs[id]).toEqual({...config, style: {customCode: newCode, customDataUpdateCode: newUpdateCode}});

    await page.goto(`/preview?id=${projectId}`);
    await expect(canvas).toBeVisible();
    await page.evaluate(layerId => {
        const manager = window.DATAVISOOL_ENV.currentManager;
        const action = window.DATAVISOOL_ENV.definitions.ECharts.getActionList().find((item: {id: string}) => item.id === 'updateData');
        action.handler(manager.layerManager.controllers[layerId], [60, 75]);
    }, id);
    await expect(layer.locator('[data-last-echarts-data]')).toHaveAttribute('data-last-echarts-data', '[60,75]');
    await layer.evaluate(element => { element.style.width = '500px'; });
    await expect.poll(() => canvas.evaluate(element => element.getBoundingClientRect().width)).toBe(500);

    await page.goto(`/release/${Buffer.from(projectId).toString('base64')}`);
    await expect(canvas).toBeVisible();
    const popupCanvas = page.locator('.popup-box-dialog canvas');
    await expect(popupCanvas).toBeVisible();
    await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        await (await startApplication()).stopPlugin('echarts');
    });
    await expect(canvas).toHaveCount(0);
    await expect(popupCanvas).toHaveCount(0);
});
