/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

const componentTypes = [
    'AntdBaseArea', 'AntdPercentArea', 'AntdStackArea',
    'AntdBaseBar', 'AntdGroupBar', 'AntdPercentBar', 'AntdRangeBar', 'AntdStackBar',
    'AntdBaseColumn', 'AntdGroupColumn', 'AntdPercentColumn', 'AntdRangeColumn', 'AntdStackColumn',
    'AntdBaseLine', 'AntdMultiLine', 'AntdStepLine',
    'AntdBaseRose', 'AntdGroupRose', 'AntdStackRose',
    'AntdScatterBubble', 'AntdScatterPoint',
    'AntdBaseRadialBar', 'AntdGauge', 'AntdLiquid', 'AntdPie', 'AntdRadar',
    'AntdRingProgress', 'AntdWordCloud', 'G2PlotCustom',
];
const projectId = 'antd-chart-fixture';
const layerId = (type: string) => `chart-${type}`;
const areaId = layerId('AntdBaseArea');
const areaView = '/src/plugins/components/antd-base-area/View.tsx';
const areaPanel = '/src/plugins/components/antd-base-area/AntdBaseAreaConfig.tsx';
const pieId = layerId('AntdPie');
const pieView = '/src/plugins/components/antd-pie/View.tsx';
const piePanel = '/src/plugins/components/antd-pie/AntdPieStyleConfig.tsx';
const chartViews = componentTypes.map(type => {
    const id = type === 'G2PlotCustom' ? 'g2plot-custom' : type.replace(/(?<=[a-z])(?=[A-Z])/g, '-').toLowerCase();
    return `/src/plugins/components/${id}/View.tsx`;
});
const sample = [{type: '历史数据', value: 13}, {type: '当前数据', value: 21}];
const historicalPie = {
    base: {id: pieId, type: 'AntdPie', name: '历史饼图'},
    style: {data: sample, angleField: 'value', colorField: 'type', radius: 0.75, innerRadius: 0.5, animation: false},
    data: {sourceType: 'static', value: sample},
    legacyExtension: {values: [0, false, '旧字段']},
};

function createProject(configs: Record<string, unknown>) {
    const types = Object.keys(configs);
    const ids = types.map(layerId);
    return {
        canvasManager: {width: 1600, height: 1120, adaptationType: 'none'},
        layerManager: {
            layerHeader: ids[0], layerTail: ids.at(-1),
            layerConfigs: Object.fromEntries(types.map((type, index) => [ids[index], {
                id: ids[index], name: type, type, prev: ids[index - 1], next: ids[index + 1],
                x: index % 6 * 260, y: Math.floor(index / 6) * 210, width: 250, height: 200, order: types.length - index,
            }])),
            elemConfigs: Object.fromEntries(types.map(type => [layerId(type), configs[type]])),
        },
    };
}

async function mockProject(page: Page) {
    const project = createProject({AntdPie: historicalPie});
    let stored = JSON.stringify(project);
    const popupId = 'pie-popup';
    const released = JSON.stringify({...project, bluePrintManager: [{
        pageId: 'pie-blueprint', pageName: '历史饼图蓝图',
        bpNodeLayoutMap: {
            [pieId]: {id: pieId, type: 'BPLayerNode', position: {x: 0, y: 0}},
            [popupId]: {id: popupId, type: 'BPPopupBoxNode', position: {x: 220, y: 0}},
        },
        bpNodeConfigMap: {
            [pieId]: {id: pieId, type: 'BPLayerNode', name: '历史饼图', enabled: true},
            [popupId]: {
                id: popupId, type: 'BPPopupBoxNode', name: '弹框', enabled: true, nodeId: pieId,
                title: '历史图表弹框', titleColor: '#ffffff', background: '#1f1f1f',
            },
        },
        bpAPMap: {[`${pieId}:loaded:1`]: [`${popupId}:open:0`]},
        bpAPLineMap: {},
        bpLines: {},
    }]});
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'chart-user', username: 'tester', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            data = {id: projectId, name: '历史图表项目', dataJson: stored};
        } else if (pathname === '/api/project/update') {
            stored = route.request().postDataJSON().dataJson;
            data = true;
        } else if (pathname.startsWith('/api/release/getReleaseInfo/')) {
            data = {encrypt: false};
        } else if (pathname === '/api/release/getReleaseData') {
            data = {name: '历史图表发布', dataJson: JSON.stringify({projectJson: released})};
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    return {replaceProject: (project: ReturnType<typeof createProject>) => { stored = JSON.stringify(project); }};
}

test.setTimeout(80_000);

test('29 种图表分别注册并按需加载，在同一项目中渲染', async ({page}) => {
    const {replaceProject} = await mockProject(page);
    const requested = new Set<string>();
    page.on('request', request => requested.add(new URL(request.url()).pathname));
    await page.goto('/home/console');
    const entries = await page.evaluate(async types => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const catalog = await app.get('designerCatalog').prepare();
        const available = catalog.listComponents();
        return types.map((type, index) => {
            const id = type === 'G2PlotCustom' ? 'g2plot-custom' : type.replace(/(?<=[a-z])(?=[A-Z])/g, '-').toLowerCase();
            const config = catalog.createInitialConfig(type);
            return {
                version: app.getPluginVersion(id),
                count: available.filter(item => item.key === type).length,
                docType: catalog.getComponent(type)?.aiDocumentation?.componentType,
                config: {...config, base: {...config?.base, id: `chart-${type}`, name: `图表 ${index}`}},
            };
        });
    }, componentTypes);
    for (const [index, type] of componentTypes.entries())
        expect(entries[index], type).toMatchObject({version: '0.1.0', count: 1, docType: type, config: {base: {type}}});
    expect([...requested].filter(path => /g2plot\.js/.test(path) || chartViews.includes(path))).toEqual([]);

    replaceProject(createProject(Object.fromEntries(componentTypes.map((type, index) => [type, entries[index].config]))));
    await page.goto(`/designer?id=${projectId}`);
    await expect.poll(() => page.evaluate(types => types.filter(type => {
        const id = `chart-${type}`;
        const canvas = document.querySelector<HTMLCanvasElement>(`#${id} canvas`);
        const instance = window.DATAVISOOL_ENV?.currentManager?.layerManager.controllers[id];
        return canvas && canvas.width > 0 && canvas.height > 0 && instance
            && Object.getPrototypeOf(instance) === Object.prototype && typeof instance.startViewEffects === 'function';
    }), componentTypes), {timeout: 35_000}).toEqual(componentTypes);
    expect(chartViews.filter(path => !requested.has(path))).toEqual([]);
    expect(requested).not.toContain(piePanel);
    expect(requested).not.toContain(areaPanel);
    await expect(page.getByText('组件渲染异常', {exact: true})).toHaveCount(0);

    for (const type of componentTypes) {
        await test.step(`${type} 原配置面板可打开`, async () => {
            const id = layerId(type);
            const menu = type === 'G2PlotCustom' ? 'custom' : 'style';
            await page.evaluate(async layerId => {
                const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
                (await startApplication()).get('editorCanvas').select([layerId], 'canvas', {kind: 'inspect', id: layerId});
            }, id);
            const menus = page.locator('.datavisool-config-menu');
            await expect(page.locator('#datavisool-config-panel .component-info-id')).toContainText(id);
            await expect(menus.getByRole('button', {name: '数据', exact: true})).toBeVisible();
            const mapping = menus.getByRole('button', {name: '映射', exact: true});
            const hasMapping = !['AntdGauge', 'AntdLiquid', 'AntdRingProgress', 'G2PlotCustom'].includes(type);
            await expect(mapping).toHaveCount(hasMapping ? 1 : 0);
            await menus.getByRole('button', {name: menu === 'custom' ? '自定义' : '样式', exact: true}).click();
            const panel = page.locator(`#datavisool-config-panel[data-config-menu="${menu}"]`);
            await expect(panel.locator('.component-info-id')).toContainText(id);
            await expect(panel.locator('.datavisool-gui').first()).toBeVisible();
        });
    }
});

test('基础面积图由 React 实例渲染，保留旧配置、右侧面板和蓝图事件', async ({page}) => {
    const {replaceProject} = await mockProject(page);
    const requested = new Set<string>();
    page.on('request', request => requested.add(new URL(request.url()).pathname));
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/home/console');
    const defaults = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const catalog = await (await startApplication()).get('designerCatalog').prepare();
        return catalog.createInitialConfig('AntdBaseArea');
    });
    const historicalArea = {
        ...defaults,
        base: {...defaults.base, id: areaId, name: '基础面积图'},
        style: {...defaults.style, animation: false},
        legacyExtension: {values: [0, false, '历史面积图']},
    };
    const project = createProject({AntdBaseArea: historicalArea});
    Object.assign(project.layerManager.layerConfigs[areaId], {x: 85, y: 55, width: 560, height: 340, name: '基础面积图'});
    replaceProject(project);

    await page.goto(`/designer?id=${projectId}`);
    const layer = page.locator(`#${areaId}`);
    const canvas = layer.locator('canvas');
    await expect(canvas).toBeVisible({timeout: 25_000});
    expect(requested).toContain(areaView);
    const reactInstance = await page.evaluate(id => {
        const instance = window.DATAVISOOL_ENV.currentManager.layerManager.controllers[id];
        return Object.getPrototypeOf(instance) === Object.prototype
            && typeof instance.startViewEffects === 'function';
    }, areaId);
    expect(reactInstance).toBe(true);

    await layer.dblclick();
    const menus = page.locator('.datavisool-config-menu');
    const panel = page.locator('#datavisool-config-panel');
    await menus.getByRole('button', {name: '映射', exact: true}).click();
    await expect(panel.getByLabel('X字段', {exact: true}).getByRole('combobox')).toContainText('name');
    await expect(panel.getByLabel('Y字段', {exact: true}).getByRole('combobox')).toContainText('value');
    await expect(menus.getByRole('button', {name: '数据', exact: true})).toBeVisible();
    await menus.getByRole('button', {name: '样式', exact: true}).click();
    for (const name of ['图形', '基础']) {
        const group = panel.getByRole('button', {name, exact: true});
        await expect(group).toBeVisible();
        if ((await group.getAttribute('aria-expanded')) === 'false') await group.click();
    }
    const baseline = panel.getByLabel('基准填充', {exact: true}).getByRole('switch');
    await expect(baseline).not.toBeChecked();
    const graphicGroup = await panel.getByRole('button', {name: '图形', exact: true}).elementHandle();
    await baseline.click();
    await expect(baseline).toBeChecked();
    await page.getByRole('button', {name: '撤销', exact: true}).click();
    await expect(baseline).not.toBeChecked();
    await page.getByRole('button', {name: '重做', exact: true}).click();
    await expect(baseline).toBeChecked();
    expect(await graphicGroup!.evaluate(element => element.isConnected)).toBe(true);
    await graphicGroup?.dispose();

    const saving = page.waitForResponse('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const saved = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded((await saving).request().postDataJSON().dataJson));
    expect(saved.layerManager.layerConfigs[areaId].type).toBe('AntdBaseArea');
    expect(saved.layerManager.elemConfigs[areaId]).toEqual({
        ...historicalArea, style: {...historicalArea.style, startOnZero: true},
    });
    await page.reload();
    await expect(canvas).toBeVisible();
    const loadedConfig = await page.evaluate(id =>
        window.DATAVISOOL_ENV.currentManager.layerManager.controllers[id].getConfig(), areaId);
    expect(loadedConfig).toEqual(saved.layerManager.elemConfigs[areaId]);

    await page.goto(`/preview?id=${projectId}`);
    await expect(canvas).toBeVisible();
    const before = await canvas.evaluate(node => (node as HTMLCanvasElement).toDataURL());
    const data = [{name: 'A', value: 40}, {name: 'B', value: 80}];
    const dataConfig = await page.evaluate(({id, values}) => {
        const {bpExecutor, layerManager} = window.DATAVISOOL_ENV.currentManager;
        const dispatch = bpExecutor.triggerComponentEvent.bind(bpExecutor);
        bpExecutor.triggerComponentEvent = (layerId, eventId, payload, index) => {
            if (layerId === id && (eventId === 'globalClick' || eventId === 'dataChange'))
                document.body.setAttribute(`data-${eventId}`, JSON.stringify(payload));
            return dispatch(layerId, eventId, payload, index);
        };
        const controller = layerManager.controllers[id];
        controller.changeData(values);
        return controller.getConfig();
    }, {id: areaId, values: data});
    expect(dataConfig.data.value).toEqual(data);
    expect(dataConfig.style.data).toEqual(data);
    await expect(page.locator('body')).toHaveAttribute('data-datachange', JSON.stringify(data));
    await expect.poll(() => canvas.evaluate(node => (node as HTMLCanvasElement).toDataURL())).not.toBe(before);
    await canvas.click();
    await expect(page.locator('body')).toHaveAttribute('data-globalclick', JSON.stringify(dataConfig));

    await page.evaluate(id => window.DATAVISOOL_ENV.currentManager.layerManager.controllers[id].setVisible(false), areaId);
    await expect(canvas).toHaveCount(0);
    await page.evaluate(id => window.DATAVISOOL_ENV.currentManager.layerManager.controllers[id].setVisible(true), areaId);
    await expect(canvas).toBeVisible();
    await page.locator('body').evaluate(body => body.removeAttribute('data-globalclick'));
    await canvas.click();
    await expect(page.locator('body')).toHaveAttribute('data-globalclick', JSON.stringify(dataConfig));

    await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        await (await startApplication()).stopPlugin('antd-base-area');
    });
    await expect(canvas).toHaveCount(0);
});

test('旧饼图编辑保存后可重开，发布时保留原类型，停用会释放图表', async ({page}) => {
    await mockProject(page);
    await page.goto(`/designer?id=${projectId}`);
    const layer = page.locator(`#${pieId}`);
    const canvas = layer.locator('canvas');
    await expect(canvas).toBeVisible({timeout: 30_000});
    await layer.dblclick();
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '样式', exact: true}).click();
    const panel = page.locator('#datavisool-config-panel');
    await panel.getByRole('button', {name: '图形', exact: true}).click();
    const radius = panel.getByLabel('外径', {exact: true}).getByRole('spinbutton');
    await expect(radius).toHaveValue('0.75');
    await radius.fill('0.8');
    await radius.press('Tab');

    const saving = page.waitForRequest('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const saved = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded((await saving).postDataJSON().dataJson));
    expect(saved.layerManager.layerConfigs[pieId].type).toBe('AntdPie');
    expect(saved.layerManager.elemConfigs[pieId]).toEqual({...historicalPie, style: {...historicalPie.style, radius: 0.8}});
    await page.reload();
    await expect(canvas).toBeVisible();
    await layer.dblclick();
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '样式', exact: true}).click();
    await panel.getByRole('button', {name: '图形', exact: true}).click();
    await expect(radius).toHaveValue('0.8');

    await page.goto(`/release/${Buffer.from(projectId).toString('base64')}`);
    await expect(canvas).toBeVisible();
    const popupChart = page.locator('.popup-box-dialog canvas');
    await expect(popupChart).toBeVisible();
    const result = await page.evaluate(async id => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        await app.stopPlugin('antd-pie');
        const catalog = await app.get('designerCatalog').prepare();
        const {layerManager} = window.DATAVISOOL_ENV.currentManager;
        return {
            pieRegistered: Boolean(catalog.getComponent('AntdPie')),
            radarRegistered: Boolean(catalog.getComponent('AntdRadar')),
            controllerMounted: Boolean(layerManager.controllers[id]),
            config: layerManager.readComponentConfig(id),
        };
    }, pieId);
    expect(result).toEqual({pieRegistered: false, radarRegistered: true, controllerMounted: false, config: historicalPie});
    await expect(canvas).toHaveCount(0);
    await expect(popupChart).toHaveCount(0);
});

test('预览中停用图表后，延迟返回的视图不会挂载', async ({page}) => {
    await mockProject(page);
    let releaseView!: () => void;
    const pendingView = new Promise<void>(resolve => { releaseView = resolve; });
    await page.route(url => url.pathname === pieView, async route => {
        await pendingView;
        await route.continue();
    });
    const loading = page.waitForRequest(request => new URL(request.url()).pathname === pieView);
    try {
        await page.goto(`/preview?id=${projectId}`);
        await loading;
        await page.evaluate(async () => {
            const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
            await (await startApplication()).stopPlugin('antd-pie');
        });
        releaseView();
        const state = await page.evaluate(async ({path, id}) => {
            await import(/* @vite-ignore */ path);
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            const {layerManager} = window.DATAVISOOL_ENV.currentManager;
            return {mounted: Boolean(layerManager.controllers[id]), config: layerManager.readComponentConfig(id)};
        }, {path: pieView, id: pieId});
        expect(state).toEqual({mounted: false, config: historicalPie});
        await expect(page.locator(`#${pieId} canvas`)).toHaveCount(0);
    } finally {
        releaseView();
    }
});
