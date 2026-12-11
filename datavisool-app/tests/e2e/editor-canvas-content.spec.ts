/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';
import type {EditorCanvasLayerEditing, EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';

declare global {
    interface Window {
        canvasBatchFixture: {canvas: EditorCanvasService; editing: EditorCanvasLayerEditing};
    }
}

test('canvas batches preserve layer structure, use shared history and stay bound to their scene', async ({page}) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => {
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'canvas-batch-fixture', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const pathname = new URL(route.request().url()).pathname;
        const id = pathname.split('/').at(-1);
        const data = pathname.startsWith('/api/project/getProjectData/')
            ? {id, name: id, dataJson: JSON.stringify({canvasManager: {width: 840, height: 480, adaptationType: 'none'}})}
            : [];
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.goto('/designer?id=canvas-batch-first');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 20_000});

    const {original, group, child} = await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const app = await startApplication();
        const canvas: EditorCanvasService = app.get('editorCanvas');
        const editing = await canvas.prepareLayerEditing();
        window.canvasBatchFixture = {canvas, editing};
        const catalog = await app.get('designerCatalog').prepare();
        const text = (id: string, pid?: string) => ({
            layer: {id, pid, type: 'BaseText', name: id, x: 10, y: 20, width: 100, height: 40},
            config: catalog.createInitialConfig('BaseText'),
        });
        const replaced = editing.updateCanvasContent([text('original')]);
        const appended = editing.updateCanvasContent([
            {layer: {id: 'group', type: 'group', name: 'Group', x: 0, y: 0, width: 100, height: 40}},
            text('child', 'group'),
        ], 'append');
        if (!replaced || !appended) throw new Error('Canvas batch was rejected');
        return {original: replaced.idMap.original, group: appended.idMap.group, child: appended.idMap.child};
    });
    const readSnapshot = () => page.evaluate(() => window.canvasBatchFixture.editing.readSnapshot());
    expect(await readSnapshot()).toMatchObject({
        layerHeader: group, layerTail: original,
        layers: {[group]: {childHeader: child, next: original}, [child]: {pid: group}, [original]: {prev: group}},
    });

    const patch = await page.evaluate(id => window.canvasBatchFixture.editing.updateCanvasContent([
        {layer: {id, x: 140, pid: 'ignored'}},
        {layer: {id, y: 160}},
        {config: {base: {id}, data: {value: 'Batch text'}}},
    ], 'patch'), child);
    expect(patch?.layerIds).toEqual([child]);
    expect(await readSnapshot()).toMatchObject({
        layers: {[child]: {x: 140, y: 160, pid: group}},
        configs: {[child]: {data: {value: 'Batch text'}}},
    });
    await page.evaluate(() => window.canvasBatchFixture.canvas.undo());
    expect((await readSnapshot())?.layers[child]).toMatchObject({x: 10, y: 20, pid: group});
    await page.evaluate(() => window.canvasBatchFixture.canvas.redo());
    expect((await readSnapshot())?.layers[child]).toMatchObject({x: 140, y: 160, pid: group});

    const cycle = await page.evaluate(() => window.canvasBatchFixture.editing.updateCanvasContent([
        {layer: {id: 'cycle', type: 'group', pid: 'cycle'}},
    ]));
    expect(cycle).toBeUndefined();
    const invalidReplace = await page.evaluate(id => window.canvasBatchFixture.editing.updateCanvasContent([
        {config: {base: {id}}},
    ]), child);
    expect(invalidReplace).toBeUndefined();
    expect((await readSnapshot())?.layerHeader).toBe(group);

    const cleared = await page.evaluate(() => window.canvasBatchFixture.editing.updateCanvasContent([]));
    expect(cleared?.removedLayerIds.sort()).toEqual([original, group, child].sort());
    expect((await readSnapshot())?.layers).toEqual({});
    await page.evaluate(() => window.canvasBatchFixture.canvas.undo());
    expect((await readSnapshot())?.layers[child]).toMatchObject({x: 140, y: 160, pid: group});

    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const app = await startApplication();
        await app.get('router').navigate('/designer?id=canvas-batch-second');
    });
    await expect.poll(() => page.evaluate(async () => {
        const {canvas, editing} = window.canvasBatchFixture;
        if (editing.canEdit()) return false;
        try { return (await canvas.prepareLayerEditing()).canEdit(); }
        catch { return false; }
    })).toBe(true);
    const switched = await page.evaluate(async () => {
        const {canvas, editing} = window.canvasBatchFixture;
        const current = await canvas.prepareLayerEditing();
        return {
            rejected: editing.updateCanvasContent([{layer: {id: 'stale', type: 'group'}}]) === undefined,
            layers: current.readSnapshot()?.layers,
            hasLegacyGlobal: Object.hasOwn(window, 'canvasContentUpdater'),
        };
    });
    expect(switched).toEqual({rejected: true, layers: {}, hasLegacyGlobal: false});
});
