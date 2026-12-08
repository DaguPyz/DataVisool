/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Locator, type Page} from '@playwright/test';
import type {IBluePrintManager} from '@datavisool/sdk/types';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';
import {backWithinDocument, editor, layers, open, openComponentInspector, publishProject, releaseUrl, renderedLayer, save, setup} from './editor-dock/support';

setup();
test.use({viewport: {width: 1600, height: 900}, actionTimeout: 10_000});

const canvas = (page: Page) => page.locator('.blue-print-canvas');
const nodes = (page: Page) => canvas(page).locator('.bp-node-container');
const node = (page: Page, id: string) => canvas(page).locator(`.bp-node-container[data-nid="${id}"]`);
const anchor = (page: Page, id: string) => canvas(page).locator(`[id="${id}"]`);
const configPanel = (page: Page) => page.locator('.bp-right[data-open="true"]');
const usedAnchor = /\bap-circle-used\b/;

async function addText(page: Page, label: string, y: number) {
    const existing = new Set((await layers(page)).map(({id}) => id));
    await open(page, '添加基础文本');
    await expect.poll(async () => (await layers(page)).length).toBe(existing.size + 1);
    const added = (await layers(page)).find(({id}) => !existing.has(id));
    if (!added) throw new Error('没有找到通过工具栏添加的文本图层');

    const properties = await openComponentInspector(page, added.id);
    await properties.getByLabel('名称', {exact: true}).getByRole('textbox').fill(label);
    for (const [field, value] of [['X轴', 60], ['Y轴', y], ['宽度', 240]] as const) {
        const input = properties.getByLabel(field, {exact: true}).getByRole('spinbutton');
        await input.fill(String(value));
        await input.press('Enter');
    }
    await page.locator('.designer-right .datavisool-config-menu').getByRole('button', {name: '样式', exact: true}).click();
    const content = properties.getByLabel('内容', {exact: true}).getByRole('textbox');
    await content.fill(label);
    await content.press('Tab');
    await expect(renderedLayer(page, '#designer-ds-content', added.id)).toHaveText(label);
    return added.id;
}

async function moveMouseBetween(page: Page, from: Locator, target: {x: number; y: number}) {
    const box = await from.boundingBox();
    if (!box) throw new Error('拖动起点不可见');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, {steps: 12});
    await page.mouse.up();
}

async function dropLayerNode(page: Page, id: string, position: {x: number; y: number}) {
    const item = page.locator(`.bp-node-list-item[data-id="${id}"]`);
    await expect(item).toBeVisible();
    const board = await canvas(page).boundingBox();
    if (!board) throw new Error('蓝图画布不可见');
    await moveMouseBetween(page, item, {x: board.x + position.x, y: board.y + position.y});
    await expect(node(page, id)).toBeVisible();
}

async function addFunctionNode(page: Page, name: string, position: {x: number; y: number}) {
    const matching = nodes(page).filter({has: page.getByText(name, {exact: true})});
    const count = await matching.count();
    await canvas(page).click({button: 'right', position});
    await page.locator('.bp-context-menu').getByRole('menuitem', {name, exact: true}).click();
    await expect(matching).toHaveCount(count + 1);
    const id = await matching.last().getAttribute('data-nid');
    if (!id) throw new Error(`无法识别新建的${name}节点`);
    return id;
}

async function connect(page: Page, start: string, end: string) {
    const startAnchor = anchor(page, start);
    const endAnchor = anchor(page, end);
    await expect(startAnchor).toBeVisible();
    await expect(endAnchor).toBeVisible();
    const origin = await startAnchor.boundingBox();
    const target = await endAnchor.boundingBox();
    if (!origin || !target) throw new Error('连线锚点不可见');
    await page.mouse.move(origin.x + origin.width / 2, origin.y + origin.height / 2);
    await expect(startAnchor).toHaveClass(/ap-circle-hit-active/);
    await page.mouse.down();
    try {
        await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, {steps: 12});
        await expect(endAnchor).toHaveClass(/ap-circle-snap-active/);
    } finally {
        await page.mouse.up();
    }
    await expect(startAnchor).toHaveClass(usedAnchor);
    await expect(endAnchor).toHaveClass(usedAnchor);
}

async function lineMidpoint(output: Locator, input: Locator) {
    const [source, target] = await Promise.all([output.boundingBox(), input.boundingBox()]);
    if (!source || !target) throw new Error('无法定位蓝图连线的锚点');
    return {
        x: (source.x + source.width / 2 + target.x + target.width / 2) / 2,
        y: (source.y + source.height / 2 + target.y + target.height / 2) / 2,
    };
}

async function editHandler(page: Page, id: string, editorClass: string, expression: string) {
    await node(page, id).locator('.bp-node-icon').dblclick();
    const code = configPanel(page).locator(`.${editorClass} .CodeMirror`);
    await code.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(expression);
    await expect(code.locator('.CodeMirror-line')).toHaveText(expression);
}

async function editPopup(page: Page, id: string, layer: string, title: string) {
    await node(page, id).locator('.bp-node-icon').dblclick();
    const config = configPanel(page).locator('.visible-node-config');
    await config.getByRole('combobox').click();
    await page.getByRole('option', {name: layer, exact: true}).click();
    const input = config.getByLabel('标题', {exact: true}).getByRole('textbox');
    await input.fill(title);
    await input.press('Tab');
    await expect(config.getByRole('combobox')).toContainText(layer);
    await expect(input).toHaveValue(title);
}

async function savedBlueprint(page: Page, projectId: string, headers: Record<string, string>) {
    const response = await page.request.get(`/api/project/getProjectData/${projectId}`, {headers});
    const result = await response.json();
    expect(result.code).toBe(200);
    const snapshot = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(result.data.dataJson));
    return snapshot.bluePrintManager as IBluePrintManager[];
}

async function expectBranch(page: Page, surface: string, trigger: string, title: string, contents: string) {
    await page.locator(surface).getByText(trigger, {exact: true}).click();
    const popup = page.getByRole('dialog').filter({has: page.getByText(title, {exact: true})});
    await expect(popup).toBeVisible();
    await expect(popup.getByText(contents, {exact: true})).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
}

async function dismissPopup(page: Page) {
    await page.locator('.datavisool-dialog-mask.visible').click({position: {x: 16, y: 16}});
    await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('界面搭建的蓝图条件分支在真实保存、重开、预览和匿名发布中执行', async ({page, browser, baseURL}) => {
    const {id: projectId, headers} = await editor(page);
    const acceptLabel = '模拟通过';
    const rejectLabel = '模拟退回';
    const content = '审批详情';
    const accept = await addText(page, acceptLabel, 90);
    const reject = await addText(page, rejectLabel, 180);
    const contentId = await addText(page, content, 270);
    const acceptedTitle = '审批已通过';
    const rejectedTitle = '审批已退回';

    await open(page, '打开蓝图编辑器');
    await expect(canvas(page).locator('.bp-line-layer canvas')).toBeVisible();
    await dropLayerNode(page, accept, {x: 370, y: 225});
    await dropLayerNode(page, reject, {x: 370, y: 470});
    await open(page, '关闭节点库');
    const decision = await addFunctionNode(page, '条件判断', {x: 660, y: 340});
    const acceptedPopup = await addFunctionNode(page, '弹框', {x: 950, y: 225});
    const rejectedPopup = await addFunctionNode(page, '弹框', {x: 950, y: 470});
    const links = [
        [`${accept}:click:1`, `${decision}:judge:0`],
        [`${reject}:click:1`, `${decision}:judge:0`],
        [`${decision}:satisfy:1`, `${acceptedPopup}:open:0`],
        [`${decision}:unSatisfy:1`, `${rejectedPopup}:open:0`],
    ] as const;
    for (const [start, end] of links) await connect(page, start, end);
    await connect(page, ...links[2]);

    const expression = `event => event?.base?.id === ${JSON.stringify(accept)}`;
    await editHandler(page, decision, 'condition-node-config', expression);
    await editPopup(page, acceptedPopup, content, acceptedTitle);
    await editPopup(page, rejectedPopup, content, rejectedTitle);
    await open(page, '返回编辑器');
    await save(page);

    const persisted = await savedBlueprint(page, projectId, headers);
    expect(persisted).toHaveLength(1);
    const [graph] = persisted;
    expect(graph.bpAPMap).toEqual(Object.fromEntries(links.map(([start, end]) => [start, [end]])));
    const savedLinks = Object.values(graph.bpLines ?? {}).map(line => [line.startAnchorId, line.endAnchorId]);
    expect(savedLinks).toHaveLength(links.length);
    expect(savedLinks).toEqual(expect.arrayContaining(links));
    expect(graph.bpNodeConfigMap?.[decision]).toMatchObject({handler: expression});
    expect(graph.bpNodeConfigMap?.[acceptedPopup]).toMatchObject({nodeId: contentId, title: acceptedTitle});
    expect(graph.bpNodeConfigMap?.[rejectedPopup]).toMatchObject({nodeId: contentId, title: rejectedTitle});

    await page.reload();
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 60_000});
    await open(page, '打开蓝图编辑器');
    await expect(nodes(page)).toHaveCount(5);
    for (const [start, end] of links) {
        await expect(anchor(page, start)).toHaveClass(usedAnchor);
        await expect(anchor(page, end)).toHaveClass(usedAnchor);
    }
    await open(page, '返回编辑器');

    const [preview] = await Promise.all([page.waitForEvent('popup'), open(page, '预览项目')]);
    await expectBranch(preview, '.datavisool-project-view', acceptLabel, acceptedTitle, content);
    await dismissPopup(preview);
    await expectBranch(preview, '.datavisool-project-view', rejectLabel, rejectedTitle, content);
    await preview.close();

    const release = await publishProject(page, {increment: true});
    const anonymous = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await expect(visitor.getByRole('dialog')).toHaveCount(0);
        await expectBranch(visitor, '.datavisool-project-release', acceptLabel, acceptedTitle, content);
        await dismissPopup(visitor);
        await expectBranch(visitor, '.datavisool-project-release', rejectLabel, rejectedTitle, content);
        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect(visitor.getByRole('dialog')).toHaveCount(0);
    } finally {
        await anonymous.close();
    }
});

test('蓝图连线撤销重做同步画布，切页保留脚本并可删除另一页后保存重开', async ({page}) => {
    const {id: projectId, headers} = await editor(page);
    await open(page, '打开蓝图编辑器');
    await open(page, '关闭节点库');
    const lineCanvas = canvas(page).locator('.bp-line-layer canvas');
    await expect(lineCanvas).toBeVisible();
    const tabs = page.getByRole('tablist', {name: '蓝图页面'}).getByRole('tab');
    const rename = async (tab: Locator, name: string) => {
        await tab.dblclick();
        const input = page.getByRole('textbox', {name: '页面名称'});
        await input.fill(name);
        await input.press('Enter');
        await expect(page.getByRole('tab', {name, exact: true})).toHaveAttribute('aria-selected', 'true');
    };
    await rename(tabs.first(), '保留的流程');
    const start = await addFunctionNode(page, '全局节点', {x: 360, y: 260});
    const logic = await addFunctionNode(page, '逻辑处理', {x: 780, y: 260});
    const startId = `${start}:allLoaded:1`;
    const endId = `${logic}:execute:0`;
    const output = anchor(page, startId);
    const input = anchor(page, endId);
    await connect(page, startId, endId);

    const midpoint = await lineMidpoint(output, input);
    // A line under the pointer changes the Pixi canvas cursor, including the dot halfway between its anchors.
    await page.mouse.move(midpoint.x, midpoint.y);
    await expect(lineCanvas).toHaveCSS('cursor', 'pointer');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(output).not.toHaveClass(usedAnchor);
    await expect(input).not.toHaveClass(usedAnchor);
    await page.mouse.move(midpoint.x, midpoint.y + 30);
    await page.mouse.move(midpoint.x, midpoint.y);
    await expect(lineCanvas).not.toHaveCSS('cursor', 'pointer');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(output).toHaveClass(usedAnchor);
    await expect(input).toHaveClass(usedAnchor);
    await page.mouse.move(midpoint.x, midpoint.y + 30);
    await page.mouse.move(midpoint.x, midpoint.y);
    await expect(lineCanvas).toHaveCSS('cursor', 'pointer');

    const expression = 'data => ({value: data?.value ?? 0})';
    await editHandler(page, logic, 'logical-process-node-config', expression);
    await open(page, '新增页面');
    await expect(tabs).toHaveCount(2);
    await rename(tabs.last(), '待删除的流程');
    await expect(nodes(page)).toHaveCount(0);
    const removed = await addFunctionNode(page, '条件判断', {x: 580, y: 300});
    await expect(node(page, removed)).toBeVisible();
    const deletePage = async () => {
        await open(page, '页面操作 待删除的流程');
        await page.getByRole('menuitem', {name: '删除页面', exact: true}).click();
        return page.getByRole('dialog').filter({hasText: '删除页面'});
    };
    const confirmation = await deletePage();
    await confirmation.getByRole('button', {name: '取消', exact: true}).click();
    await expect(node(page, removed)).toBeVisible();
    const confirmed = await deletePage();
    await confirmed.getByRole('button', {name: '确定', exact: true}).click();
    await expect(tabs).toHaveCount(1);
    await expect(tabs.first()).toHaveText('保留的流程');
    await expect(nodes(page)).toHaveCount(2);
    await expect(output).toHaveClass(usedAnchor);
    const afterDelete = await lineMidpoint(output, input);
    await page.mouse.move(afterDelete.x, afterDelete.y);
    await expect(lineCanvas).toHaveCSS('cursor', 'pointer');
    await open(page, '返回编辑器');
    await save(page);
    const persisted = await savedBlueprint(page, projectId, headers);
    expect(persisted).toHaveLength(1);
    const [graph] = persisted;
    expect(graph.pageName).toBe('保留的流程');
    expect(graph.bpNodeLayoutMap?.[removed]).toBeUndefined();
    expect(graph.bpNodeConfigMap?.[logic]).toMatchObject({handler: expression});
    expect(graph.bpAPMap).toEqual({[startId]: [endId]});

    await page.reload();
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 60_000});
    await open(page, '打开蓝图编辑器');
    await expect(tabs).toHaveCount(1);
    await expect(tabs.first()).toHaveText('保留的流程');
    await expect(nodes(page)).toHaveCount(2);
    await expect(output).toHaveClass(usedAnchor);
    await expect(input).toHaveClass(usedAnchor);
});
