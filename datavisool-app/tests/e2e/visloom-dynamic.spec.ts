/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test} from '@playwright/test';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {Visloom} from '../../src/visloom/Visloom.ts';

test('已挂载的 P 上按激活结果提交或撤销组件与工作台页面', async ({page}) => {
    await page.goto('/login');
    await expect(page.getByRole('textbox', {name: /用户名|Username/})).toBeVisible();
    const results = await page.evaluate(async () => {
        const {startApplication} = await import('/src/bootstrap/startApplication.ts');
        const app: Visloom = await startApplication();
        const catalog = await app.get('designerCatalog').prepare();
        const pages = app.get('workbenchPages');
        const sources = app.get('dataSources');
        const sourceChanges: boolean[] = [];
        const unsubscribe = sources.subscribe(() => sourceChanges.push(!!sources.getSource('phase-two')));
        const key = 'PhaseTwoSalesChart';
        const read = () => [!!catalog.getComponent(key), pages.getMenuEntries().some(item => item.pageKey === 'phase-two')];
        const checks: boolean[][] = [];
        for (const fail of [true, false]) {
            const extension: Plugin = {
                id: 'phase-two-extension', version: '1.0.0',
                requires: ['designerLayerRenderers', 'workbenchPages', 'dataSources'], provides: [],
                async activate(ctx) {
                    ctx.dataSources.registerSource({sourceType: 'phase-two', label: '动态数据源', start() {}});
                    ctx.designerLayerRenderers.registerReactComponent({
                        baseInfo: {compKey: key, compName: '阶段二销售图表', categorize: 'chart'},
                        thumbnail: null, events: [], createInitialConfig: () => ({base: {id: '', name: '销售', type: key}}),
                        loadView: async () => { throw new Error('This test only registers the view.'); },
                    });
                    ctx.workbenchPages.registerPage({
                        key: 'phase-two', menu: {label: '阶段二页面', order: 110}, render: () => '阶段二页面',
                    });
                    await Promise.resolve();
                    checks.push(read());
                    if (fail) {
                        // A later registration fails during commit, after the previous two succeeded.
                        ctx.workbenchPages.registerPage({key: 'console', render: () => 'duplicate'});
                    }
                },
            };
            try {
                await app.registerPlugin(extension);
                if (fail) throw Error('Expected duplicate page to fail');
            } catch (error) {
                if (!fail || !String(error).includes('Duplicate workbench page')) throw error;
            }
            checks.push(read());
        }
        await app.stopPlugin('phase-two-extension');
        checks.push(read());
        unsubscribe();
        return {checks, sourceChanges, builtin: !!catalog.getComponent('BaseButton'), home: pages.pathFor('console')};
    });
    expect(results).toEqual({
        checks: [[false, false], [false, false], [false, false], [true, true], [false, false]],
        sourceChanges: [true, false], builtin: true, home: '/home/console',
    });
});

test('Agent 工具管理拒绝重名、越权、过期调用，普通写操作不会误报为修改画布', async ({page}) => {
    await page.goto('/login');
    await expect(page.getByRole('textbox', {name: /用户名|Username/})).toBeVisible();
    const results = await page.evaluate(async () => {
        const {startApplication} = await import('/src/bootstrap/startApplication.ts');
        const {projectEvent} = await import('/src/plugins/editor-ai/api/eventProjection.ts');
        const app: Visloom = await startApplication();
        const tools = app.get('agentTools');
        let count = 0;
        const entry = {name: 'save_station', description: '保存站点', executor: 'frontend', permission: 'approval',
            presentation: {title: '保存换乘站', detail: '保存站点'}, parameters: {type: 'object'}, execute: () => ++count} as const;
        const release = tools.register(entry);
        const handle = tools.get(entry.name)!;
        let duplicate = false;
        try { tools.registerAll([{...entry, name: 'another_station'}, entry]); }
        catch { duplicate = !tools.get('another_station'); }
        const invoke = (readOnly: boolean, approve: () => Promise<boolean>) =>
            handle.execute({}, {} as never, new AbortController().signal, {readOnly, approve, isActive: () => true})
                .catch(() => 'blocked');
        const denied = await invoke(true, async () => true);
        const rejected = await invoke(false, async () => false);
        const saved = await invoke(false, async () => true);
        const replaced = await invoke(false, async () => {
            release();
            tools.register(entry);
            return true;
        });
        release();
        const projected = projectEvent({eventId: '1', turnId: '1', sequence: 1, type: 'frontend.effect.completed',
            payload: {operationType: entry.name, status: 'applied'}});
        return {duplicate, denied, rejected, saved, replaced, count, live: !!tools.get(entry.name),
            kind: projected.kind, hasCanvasReceipt: 'operation' in projected.payload};
    });
    expect(results).toEqual({duplicate: true, denied: 'blocked', rejected: {confirmed: false, code: 'user_rejected'},
        saved: 1, replaced: 'blocked', count: 1, live: true, kind: 'agent.frontend_tool.applied', hasCanvasReceipt: false});
});
