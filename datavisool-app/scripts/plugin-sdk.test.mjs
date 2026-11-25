/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {PluginStopCancelledError} from '@datavisool/sdk/plugin';
import {Visloom} from '../src/visloom/index.ts';
import {createPluginDocArticles} from './plugin-docs.mjs';

const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'));

function createPluginProject(root) {
    const modules = join(root, 'node_modules');
    const sdk = dirname(dirname(fileURLToPath(import.meta.resolve('@datavisool/sdk/plugin'))));
    const reactTypes = dirname(fileURLToPath(import.meta.resolve('@types/react/package.json')));
    mkdirSync(join(root, 'src'), {recursive: true});
    mkdirSync(join(modules, '@datavisool'), {recursive: true});
    mkdirSync(join(modules, '@types'), {recursive: true});
    symlinkSync(sdk, join(modules, '@datavisool/sdk'), 'junction');
    symlinkSync(reactTypes, join(modules, '@types/react'), 'junction');
    writeFileSync(join(root, 'package.json'), JSON.stringify({type: 'module'}));
    writeFileSync(join(root, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {
            target: 'ES2022', module: 'NodeNext', strict: true, declaration: true, rootDir: 'src', outDir: 'dist',
        },
        include: ['src'],
    }));
}

test('plugin B gets typed service properties from only the declaration emitted by plugin A', async t => {
    const work = mkdtempSync(join(tmpdir(), 'datavisool-plugin-test-'));
    t.after(() => rmSync(work, {recursive: true, force: true}));
    const provider = join(work, 'plugin-a');
    const consumer = join(work, 'plugin-b');
    createPluginProject(provider);
    createPluginProject(consumer);
    writeFileSync(join(provider, 'src/report.ts'), `
import type {} from '@datavisool/sdk/plugin';

export interface ReportService {
    formatTitle(title: string): string;
}

declare module '@datavisool/sdk/plugin' {
    interface PluginServices {
        reports: ReportService;
    }
}
`);
    writeFileSync(join(provider, 'src/index.ts'), `
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from './report.js';

export default function createProvider(): Plugin {
    return {
        id: 'example/report-provider',
        version: '0.1.0',
        requires: [],
        provides: ['reports'],
        activate(ctx) {
            ctx.provide('reports', {formatTitle: title => 'Report: ' + title.trim()});
        },
    };
}
`);
    execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], {cwd: provider});

    const types = join(consumer, 'src/types');
    mkdirSync(types);
    copyFileSync(join(provider, 'dist/report.d.ts'), join(types, 'report.d.ts'));
    writeFileSync(join(consumer, 'src/index.ts'), `
import type {PluginContext, Plugin} from '@datavisool/sdk/plugin';
import {homeRouteId} from '@datavisool/sdk/plugin/contracts/router';

export let formatted = '';
export let activeContext: PluginContext;

export function checkTypes(ctx: PluginContext) {
    // @ts-expect-error Every plugin must declare a release version.
    const missingVersion: Plugin = {id: 'example/missing-version', requires: [], provides: [], activate() {}};
    // @ts-expect-error ReportService only accepts string titles.
    ctx.reports.formatTitle(123);
    // @ts-expect-error Undeclared methods are absent from the imported contract.
    ctx.reports.publish();
    return ctx.router.pathFor(homeRouteId);
}

export default function createConsumer(): Plugin {
    return {
        id: 'example/report-consumer',
        version: '0.1.0',
        requires: ['reports'],
        provides: [],
        activate(ctx) {
            activeContext = ctx;
            formatted = ctx.reports.formatTitle('  Monthly sales  ');
        },
    };
}
`);
    execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], {cwd: consumer});

    const {default: createProvider} = await import(pathToFileURL(join(provider, 'dist/index.js')).href);
    const client = await import(pathToFileURL(join(consumer, 'dist/index.js')).href);
    const plugin = createProvider();
    const runtime = new Visloom();
    await assert.rejects(
        runtime.start([plugin, {...plugin, id: 'example/another-provider'}]),
        /has multiple providers/,
    );
    await assert.rejects(runtime.start([client.default()]), /requires service 'reports', which has no provider/);
    await assert.rejects(runtime.start([{...plugin, provides: ['provide']}]), /reserved service name 'provide'/);
    await runtime.start([client.default(), plugin]);
    assert.equal(client.formatted, 'Report: Monthly sales');
    assert.equal(client.activeContext.reports, runtime.get('reports'));
    await assert.rejects(runtime.stopPlugin(plugin.id), /required by plugins/);
    await runtime.stop();
    assert.throws(() => client.activeContext.reports, /context is no longer active/);
});

test('the Web runtime recognizes stop cancellation from the SDK', async () => {
    const runtime = new Visloom();
    const cancelled = new PluginStopCancelledError();
    let shouldCancel = true;
    await runtime.start([{
        id: 'example/cancel-stop',
        version: '0.1.0',
        requires: [],
        provides: [],
        activate(ctx) {
            ctx.onStop({prepare() {
                if (shouldCancel) throw cancelled;
            }});
        },
    }]);
    await assert.rejects(runtime.stop(), error => error === cancelled);
    shouldCancel = false;
    await runtime.stop();
});

test('Visloom requires plugin versions before activation and keeps them while the plugins are active', async () => {
    const runtime = new Visloom();
    const activated = [];
    const createPlugin = (id, version) => ({
        id, version, requires: [], provides: [],
        activate() { activated.push(id); },
    });
    const first = createPlugin('first', '1.2.3');
    const second = createPlugin('second', '2.0.0-rc.1');
    const missingVersion = {id: 'missing', requires: [], provides: [], activate() {}};
    await assert.rejects(runtime.start([first, missingVersion]), /Plugin 'missing'.*version/);
    await assert.rejects(runtime.start([first, createPlugin('bad', ' ')]), /Plugin 'bad'.*version/);
    assert.deepEqual(activated, []);

    await runtime.start([first, second]);
    first.version = '9.0.0';
    assert.equal(runtime.getPluginVersion('first'), '1.2.3');
    assert.equal(runtime.getPluginVersion('second'), '2.0.0-rc.1');
    await runtime.stopPlugin('first');
    assert.equal(runtime.getPluginVersion('first'), undefined);
    assert.equal(runtime.getPluginVersion('second'), '2.0.0-rc.1');
    await runtime.stop();
    assert.equal(runtime.getPluginVersion('second'), undefined);
});

test('the built-in inventory matches the plugin versions and services read from the startup declarations', () => {
    const {articles: [overview]} = createPluginDocArticles();
    const inventory = readFileSync(new URL('../../datavisool-doc/系统内置插件清单.md', import.meta.url), 'utf8');
    const declarations = [...overview.markdown.matchAll(/^\| (?:\[)?`([^`]+)`[^|\r\n]* \| `([^`]+)` \| ([^|\r\n]+) \| ([^|\r\n]+) \|$/gm)]
        .map(([, id, version, requires, provides]) => [id, version, provides, requires]);
    const documented = [...inventory.matchAll(/^\| [^|\r\n]+ \| `([^`]+)` \| `([^`]+)` \| ([^|\r\n]+) \| ([^|\r\n]+) \|$/gm)]
        .map(([, id, version, provides, requires]) => [id, version, provides, requires]);
    assert.ok(declarations.length > 0);
    assert.deepEqual(documented.sort(), declarations.sort());
});

test('the published layout contract keeps each scene and region typed', t => {
    const root = mkdtempSync(join(tmpdir(), 'datavisool-layout-contract-'));
    t.after(() => rmSync(root, {recursive: true, force: true}));
    createPluginProject(root);
    writeFileSync(join(root, 'src/layout.ts'), `
import type {LayoutService} from '@datavisool/sdk/plugin/contracts/layout';
import {EditorRegion, editorLayoutInterfaceVersion, type EditorLayoutApi} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {WorkbenchRouteViewProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';

declare module '@datavisool/sdk/plugin/contracts/layout' {
    interface LayoutScenes {
        reports: {readonly layoutId: string; setTitle(title: string): void};
    }
}

export function checkContracts(layout: LayoutService) {
    const workbench = layout.resolveLayout('workbench');
    const editor: EditorLayoutApi = layout.resolveLayout('editor');
    layout.registerLayout({
        sceneId: 'editor', layoutId: 'editor.columns', pluginId: 'columns', priority: 0, interfaceVersion: editorLayoutInterfaceVersion,
        create: () => ({api: {layoutId: 'editor.columns', regionRules: {
            toolbar: ({priority, variant}) => variant === 'standard' ? priority + 20 : priority,
        }, View: ({project}) => project.name ?? null}}),
    });
    // @ts-expect-error A rule must score the candidate with a number.
    const invalid: EditorLayoutApi['regionRules'] = {toolbar: candidate => candidate.pluginId};
    const toolbar: Parameters<typeof EditorRegion>[0] = {name: 'toolbar'};
    // @ts-expect-error The header has three independent regions.
    const oldHeader: typeof toolbar = {name: 'header'};
    // @ts-expect-error Workbench routes and editor layouts receive different props.
    const routeLayout: typeof workbench.View = editor.View;
    const reports = layout.resolveLayout('reports');
    workbench.registerRegion('logo', {id: 'brand', View: ({compact}) => compact ? 'DV' : 'DataVisool'});
    reports.setTitle('Reports');
    // @ts-expect-error The workbench does not define a report toolbar region.
    workbench.registerRegion('toolbar', {id: 'reports-toolbar', View: () => null});
    // @ts-expect-error A route view requires outlet and location, which the logo never receives.
    workbench.registerRegion('logo', {id: 'route', View: ({outlet}: WorkbenchRouteViewProps) => outlet});
    // @ts-expect-error The reports scene does not expose workbench region registration.
    reports.registerRegion('logo', {id: 'brand', View: () => null});
    layout.registerLayout({
        sceneId: 'reports', layoutId: 'reports.grid', pluginId: 'reports', priority: 0, interfaceVersion: 1,
        // @ts-expect-error A factory must implement the API of the candidate's scene.
        create: () => ({api: workbench}),
    });
}
`);
    execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], {cwd: root});
});
