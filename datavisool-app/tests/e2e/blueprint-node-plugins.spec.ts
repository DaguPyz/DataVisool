/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Locator, type Page} from '@playwright/test';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

type LegacyNode = {
    id: string;
    name: string;
    type: string;
    input?: Array<[string, string]>;
    output?: Array<[string, string]>;
    config?: Record<string, unknown>;
};

const legacyNodes: LegacyNode[] = [
    {id: 'global', name: '全局节点', type: 'BPGlobalNode', output: [['allLoaded', '所有组件加载完成时']], config: {type: 'BPGlobal'}},
    {id: 'condition', name: '条件判断', type: 'BPConditionNode',
        input: [['judge', '判断']], output: [['satisfy', '满足'], ['unSatisfy', '不满足']], config: {handler: '() => true'}},
    {id: 'process', name: '逻辑处理', type: 'BPLogicalProcessNode',
        input: [['execute', '执行']], output: [['afterExecute', '执行后']], config: {handler: 'async () => []'}},
    {id: 'visible', name: '显示隐藏', type: 'BPVisibleNode',
        input: [['changeVisible', '切换显隐']], config: {nodeConfig: {nodeIds: ['legacy-layer']}}},
    {id: 'websocket', name: 'WebSocket', type: 'BPWebSocketNode',
        input: [['init', '初始化'], ['send', '发送数据']],
        output: [['onOpen', '打开连接时'], ['onMessage', '接收数据时'], ['onClose', '连接关闭时']],
        config: {nodeConfig: {url: 'ws://fixture.invalid/socket', protocols: 'legacy'}}},
    {id: 'mqtt', name: 'MQTT', type: 'BPMqttNode',
        input: [['subscribe', '订阅主题'], ['publish', '发送数据']],
        output: [['connect', '打开连接时'], ['message', '接收数据时'], ['close', '连接关闭时']],
        config: {nodeConfig: {host: 'ws://fixture.invalid', port: 1884, path: '/mqtt', topics: 'legacy-topic', qos: 1}}},
    {id: 'timer', name: 'Timer', type: 'BPTimerNode', output: [['scheduledExecute', '定时执行']], config: {interval: 12, loop: false}},
    {id: 'popup', name: '弹框', type: 'BPPopupBoxNode', input: [['open', '打开']],
        config: {nodeId: 'legacy-layer', title: '旧弹框', titleColor: '#ffffff', background: '#1f1f1f'}},
];

const links = [
    ['global:allLoaded:1', 'condition:judge:0'],
    ['condition:satisfy:1', 'process:execute:0'],
    ['process:afterExecute:1', 'visible:changeVisible:0'],
    ['global:allLoaded:1', 'popup:open:0'],
] as const;
const positions = links.map(([startAnchorId, endAnchorId], index) => ({
    id: `link-${index}`, startAnchorId, endAnchorId,
    startPoint: {x: 300, y: 200}, endPoint: {x: 560, y: 200},
    firstCP: {x: 430, y: 200}, secondCP: {x: 430, y: 200},
    color: '#4ba6ff', lineWidth: 1,
}));
const anchorMap: Record<string, string[]> = {};
const anchorLineMap: Record<string, string[]> = {};
for (const {id, startAnchorId, endAnchorId} of positions) {
    (anchorMap[startAnchorId] ??= []).push(endAnchorId);
    (anchorLineMap[startAnchorId] ??= []).push(id);
    (anchorLineMap[endAnchorId] ??= []).push(id);
}

function anchors(nodeId: string, items: Array<[string, string]> = [], type: 0 | 1) {
    return items.map(([key, name]) => {
        const id = `${nodeId}:${key}:${type}`;
        return {id, type, name, used: Boolean(anchorLineMap[id])};
    });
}

const legacyPage = {
    pageId: 'legacy-page',
    pageName: '旧蓝图页面',
    bpAPMap: anchorMap,
    bpAPLineMap: anchorLineMap,
    bpLines: Object.fromEntries(positions.map(line => [line.id, line])),
    bpNodeLayoutMap: Object.fromEntries(legacyNodes.map(({id, type}, index) => [
        id, {id, type, position: {x: 350 + index % 3 * 230, y: 120 + Math.floor(index / 3) * 210}},
    ])),
    bpNodeConfigMap: Object.fromEntries(legacyNodes.map(node => [node.id, {
        id: node.id, type: node.type, name: node.name, enabled: true, ...node.config,
        input: anchors(node.id, node.input, 0), output: anchors(node.id, node.output, 1),
    }])),
};

const project = {
    canvasManager: {width: 840, height: 480, adaptationType: 'none'},
    layerManager: {
        layerHeader: 'legacy-layer',
        layerTail: 'legacy-layer',
        layerConfigs: {'legacy-layer': {
            id: 'legacy-layer', type: 'BaseColorBlock', name: '旧项目组件', x: 20, y: 30, width: 160, height: 100, order: 1,
        }},
        elemConfigs: {'legacy-layer': {
            base: {id: 'legacy-layer', type: 'BaseColorBlock', name: '旧项目组件'},
            style: {background: '#009DFF33', borderRadius: 0, borderWidth: 0, borderColor: '#74747400', borderStyle: 'none'},
        }},
    },
    bluePrintManager: legacyPage,
};

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'legacy-node-fixture', username: 'tester', name: 'Tester', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            data = {id: 'legacy-nodes', name: '旧蓝图项目', dataJson: JSON.stringify(project)};
        } else if (pathname === '/api/project/update') {
            data = true;
        } else if (pathname.startsWith('/api/release/getReleaseInfo/')) {
            data = {encrypt: false};
        } else if (pathname === '/api/release/getReleaseData') {
            data = {name: '旧蓝图项目', dataJson: JSON.stringify({projectJson: JSON.stringify(project), fonts: [], dynamicScripts: [], components: []})};
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
});

function openNodeConfig(page: Page, id: string): Promise<void> {
    return page.locator(`.bp-node-container[data-nid="${id}"] .bp-node-icon`).dblclick();
}

function inputWithValue(area: Locator, value: string): Locator {
    return area.locator(`input[value="${value}"]`);
}

test('旧项目的八种节点可打开配置、回存，并可单独停用其中一个插件', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/designer?id=legacy-nodes');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 20_000});
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();
    await expect(page.getByRole('tab', {name: '旧蓝图页面'})).toBeVisible();
    await page.getByRole('button', {name: '功能节点', exact: true}).click();
    const palette = page.locator('.bp-node-list .bp-node-list-item');
    await expect(palette).toHaveText(legacyNodes.map(({name, id}) => id === 'timer' ? '定时器' : name));
    const panel = page.locator('.bp-right');
    const checks: Array<[string, (panel: Locator) => Locator]> = [
        ['global', area => area.getByText('启用', {exact: true})],
        ['condition', area => area.locator('.condition-node-config .CodeMirror')],
        ['process', area => area.locator('.logical-process-node-config .CodeMirror')],
        ['visible', area => area.getByText('绑定节点', {exact: true})],
        ['websocket', area => inputWithValue(area, 'ws://fixture.invalid/socket')],
        ['mqtt', area => inputWithValue(area, 'legacy-topic')],
        ['timer', area => inputWithValue(area, '12')],
        ['popup', area => inputWithValue(area, '旧弹框')],
    ];
    for (const [id, field] of checks) {
        await openNodeConfig(page, id);
        await expect(field(panel)).toBeVisible();
        const savedNode = legacyPage.bpNodeConfigMap[id]!;
        for (const anchor of [...savedNode.input, ...savedNode.output]) {
            await expect(page.locator(`[id="${anchor.id}"]`)).toHaveCount(1);
        }
    }

    await openNodeConfig(page, 'timer');
    await inputWithValue(panel, '12').fill('15');

    await openNodeConfig(page, 'condition');
    await expect(panel.locator('.condition-node-config .CodeMirror')).toBeVisible();
    const stopped = await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const application = await startApplication();
        await application.stopPlugin('blueprint-node-condition');
        return {
            conditionViewMounted: Boolean(document.querySelector('.condition-node-config')),
            conditionVersion: application.getPluginVersion('blueprint-node-condition'),
            logicVersion: application.getPluginVersion('blueprint-node-logical-process'),
        };
    });
    expect(stopped).toEqual({conditionViewMounted: false, conditionVersion: undefined, logicVersion: '0.1.0'});
    await expect(palette).toHaveCount(7);
    await expect(palette.filter({hasText: '条件判断'})).toHaveCount(0);
    await expect(page.getByRole('tab', {name: '旧蓝图页面'})).toBeVisible();

    await page.getByRole('button', {name: '返回编辑器'}).click();
    const saveRequest = page.waitForRequest('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const savedProject = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded((await saveRequest).postDataJSON().dataJson));
    const savedPage = savedProject.bluePrintManager[0];
    expect(savedPage.bpAPMap).toEqual(legacyPage.bpAPMap);
    expect(savedPage.bpAPLineMap).toEqual(legacyPage.bpAPLineMap);
    expect(savedPage.bpNodeLayoutMap).toEqual(legacyPage.bpNodeLayoutMap);
    expect(savedPage.bpNodeConfigMap).toEqual({
        ...legacyPage.bpNodeConfigMap, timer: {...legacyPage.bpNodeConfigMap.timer, interval: 15},
    });
});

test('预览和发布沿用单页旧格式及其连线，执行分支、异步处理、显隐和弹框', async ({page}) => {
    for (const path of ['/preview?id=legacy-nodes', `/release/${Buffer.from('legacy-nodes').toString('base64')}`]) {
        await page.goto(path);
        await expect(page.locator('#legacy-layer [data-layer-transform="legacy-layer"]'))
            .toHaveCSS('visibility', 'hidden', {timeout: 20_000});
        await expect(page.locator('.popup-box-dialog').getByText('旧弹框', {exact: true})).toBeVisible();
    }
});
