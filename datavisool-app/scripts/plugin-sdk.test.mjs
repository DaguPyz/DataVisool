/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import process from 'node:process';
import test from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {PluginStopCancelledError} from '@datavisool/sdk/plugin';
import {createAppRuntime, mountAppRuntime} from '../src/bootstrap/createAppRuntime.ts';
import {getContext, Visloom} from '../src/visloom/index.ts';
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

test('service keys infer values and match across separately loaded contracts', async t => {
    const root = mkdtempSync(join(tmpdir(), 'datavisool-service-key-'));
    t.after(() => rmSync(root, {recursive: true, force: true}));
    createPluginProject(root);
    const contract = `
import {createServiceKey} from '@datavisool/sdk/plugin';

export interface ReportService {
    format(title: string): string;
}

export const reportsKey = createServiceKey<ReportService>('example/reports');
`;
    writeFileSync(join(root, 'src/provider-contract.ts'), contract);
    writeFileSync(join(root, 'src/consumer-contract.ts'), contract);
    writeFileSync(join(root, 'src/index.ts'), `
import type {Plugin, PluginContext} from '@datavisool/sdk/plugin';
import {reportsKey as providedKey} from './provider-contract.js';
import {reportsKey as requiredKey} from './consumer-contract.js';

export function checkTypes(context: PluginContext) {
    // @ts-expect-error The key requires a service matching its interface.
    context.provide(providedKey, {format: 1});
    // @ts-expect-error The service method takes a string.
    context.get(requiredKey).format(123);
    // @ts-expect-error The service may be absent when accessed through getOptional.
    context.getOptional(requiredKey).format('title');
}

export let formatted = '';
export const provider: Plugin = {
    id: 'typed-reports-provider', version: '1.0.0', requires: [], provides: [providedKey],
    activate(context) {
        context.provide(providedKey, {format: title => title.trim()});
    },
};
export const consumer: Plugin = {
    id: 'typed-reports-consumer', version: '1.0.0', requires: [requiredKey], provides: [],
    activate(context) {
        formatted = context.get(requiredKey).format(' Monthly sales ');
    },
};
`);
    execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], {cwd: root});

    const client = await import(pathToFileURL(join(root, 'dist/index.js')).href);
    assert.deepEqual(client.provider.provides, ['example/reports']);
    const runtime = new Visloom();
    await runtime.start([client.consumer, client.provider]);
    assert.equal(client.formatted, 'Monthly sales');
    await runtime.stop();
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

test('the mounted application shares one context and reads registered services by name', async t => {
    const cancelled = new PluginStopCancelledError();
    let cancelStop = true;

    assert.throws(getContext, /not initialized/);
    const reports = {formatTitle: value => value.trim()};
    const runtime = await createAppRuntime([{
        id: 'fixture-host', version: '1.0.0', requires: [], provides: ['layout', 'ui'],
        activate(context) {
            context.provide('layout', {prepareStartup() { assert.equal(getContext(), runtime.context); }});
            context.provide('ui', {mount() { assert.equal(getContext(), runtime.context); }});
            context.onStop({prepare() { if (cancelStop) throw cancelled; }});
        },
    }, {
        id: 'fixture-reports', version: '1.0.0', requires: ['reports'], provides: [],
        activate(context) {
            assert.equal(context.reports, reports);
            assert.throws(() => context.get('ui'), /undeclared service 'ui'/);
        },
    }, {
        id: 'fixture-report-provider', version: '1.0.0', requires: [], provides: ['reports'],
        activate(context) { context.provide('reports', reports); },
    }], [{id: 'fixture-export-provider', provides: ['exports']}]);
    t.after(async () => {
        cancelStop = false;
        await runtime.stop();
    });

    await mountAppRuntime(runtime, {});
    const context = getContext();
    assert.equal(context, getContext());
    assert.equal(context.get('reports'), reports);
    assert.equal(context.get('ui'), runtime.get('ui'));
    assert.throws(() => context.get('exports'), /Service 'exports' has no active provider.*'fixture-export-provider'.*installed and loaded/);
    assert.throws(() => context.get('unknownService'), /Service 'unknownService' is not registered.*enable a plugin/);
    await assert.rejects(mountAppRuntime(runtime, {}), /already initialized/);
    await assert.rejects(runtime.stop(), error => error === cancelled);
    assert.equal(getContext(), context);

    await runtime.stopPlugin('fixture-reports');
    assert.equal(context.get('reports'), reports);
    await runtime.stopPlugin('fixture-report-provider');
    assert.throws(() => context.get('reports'), /Service 'reports' has no active provider.*'fixture-report-provider'.*installed and loaded/);
    cancelStop = false;
    await runtime.stop();
    assert.throws(getContext, /not initialized/);
    assert.throws(() => context.get('reports'), /Visloom is not running/);
});

test('the application context is cleared when mounting fails', async () => {
    const failure = new Error('mount failed');
    const runtime = new Visloom();
    await runtime.start([{
        id: 'fixture-host', version: '1.0.0', requires: [], provides: ['layout', 'ui'],
        activate(context) {
            context.provide('layout', {prepareStartup() {}});
            context.provide('ui', {mount() { throw failure; }});
        },
    }]);
    await assert.rejects(mountAppRuntime(runtime, {}), error => error === failure);
    assert.throws(getContext, /not initialized/);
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

test('an optional service is available in activation order and its provider can stop independently', async () => {
    const runtime = new Visloom();
    const reports = {count: () => 42};
    const provider = {
        id: 'report-provider', version: '1.0.0', requires: [], provides: ['reports'],
        activate(context) { context.provide('reports', reports); },
    };
    let consumerContext;
    let activationService;
    const consumer = {
        id: 'report-consumer', version: '1.0.0', requires: [], optionalRequires: ['reports'], provides: [],
        activate(context) {
            consumerContext = context;
            activationService = context.getOptional('reports');
        },
    };

    await runtime.start([consumer]);
    assert.equal(activationService, undefined);
    assert.throws(() => consumerContext.getOptional('undeclared'), /undeclared optional service/);
    await runtime.stop();

    await runtime.start([consumer, provider]);
    assert.equal(activationService, reports);
    await runtime.stopPlugin('report-provider');
    assert.equal(consumerContext.getOptional('reports'), undefined);
    assert.equal(runtime.getPluginVersion('report-consumer'), '1.0.0');
    await runtime.stop();
});

test('a deferred optional dependency can point back to a plugin that requires the consumer', async () => {
    const runtime = new Visloom();
    const activationOrder = [];
    const templates = {save() {}};
    let canvasContext;
    const canvas = {
        id: 'canvas', version: '1.0.0', requires: [], deferredOptionalRequires: ['templates'], provides: ['canvas'],
        activate(context) {
            canvasContext = context;
            assert.throws(() => context.getOptional('templates'), /after startup/);
            activationOrder.push('canvas');
            context.provide('canvas', {});
        },
    };
    const templateLibrary = {
        id: 'template-library', version: '1.0.0', requires: ['canvas'], provides: ['templates'],
        activate(context) {
            assert.ok(context.get('canvas'));
            assert.throws(() => canvasContext.getOptional('templates'), /after startup/);
            activationOrder.push('template-library');
            context.provide('templates', templates);
        },
    };
    await assert.rejects(runtime.start([templateLibrary, {
        ...canvas, deferredOptionalRequires: [], optionalRequires: ['templates'],
    }]), /dependency cycle/);
    await assert.rejects(runtime.start([templateLibrary, {
        ...canvas, optionalRequires: ['templates'],
    }]), /both a startup and a deferred dependency/);
    assert.deepEqual(activationOrder, []);

    await runtime.start([templateLibrary, canvas]);
    assert.deepEqual(activationOrder, ['canvas', 'template-library']);
    assert.equal(canvasContext.getOptional('templates'), templates);
    assert.throws(() => canvasContext.get('templates'), /undeclared service/);
    await runtime.stopPlugin('template-library');
    assert.equal(canvasContext.getOptional('templates'), undefined);
    await runtime.stop();

    await runtime.start([canvas]);
    assert.equal(canvasContext.getOptional('templates'), undefined);
    await runtime.stop();
});

test('the built-in inventory matches the plugin versions and services read from the startup declarations', () => {
    const {articles: [overview]} = createPluginDocArticles();
    const inventory = readFileSync(new URL('../../datavisool-doc/系统内置插件清单.md', import.meta.url), 'utf8');
    const format = names => names.map(name => '`' + name + '`').join('、') || '—';
    const dependencySuffix = {required: '', optional: '（可选）', deferred: '（延迟可选）'};
    const formatDependencies = dependencies => dependencies.map(({service, kind}) =>
        '`' + service + '`' + dependencySuffix[kind]).join('、') || '—';
    const declarations = overview.plugins.map(({id, version, dependencies, provides}) => [
        id, version, format(provides.map(c => c.id)), formatDependencies(dependencies),
    ]);
    const documented = [...inventory.matchAll(/^\| [^|\r\n]+ \| `([^`]+)` \| `([^`]+)` \| ([^|\r\n]+) \| ([^|\r\n]+) \|$/gm)]
        .map(([, id, version, provides, requires]) => [id, version, provides, requires]);
    assert.ok(declarations.length > 0);
    assert.deepEqual(documented.sort(), declarations.sort());
    const plugin = id => overview.plugins.find(p => p.id === id);
    assert.equal(plugin('project-loading').name, '共用项目加载框架');
    assert.deepEqual(plugin('project-loading').dependencies, [
        {service: 'designerProjectHost', kind: 'required', provider: 'designer-runtime'},
        {service: 'backendRequest', kind: 'required', provider: 'backend-request'},
        {service: 'blueprintRuntime', kind: 'required', provider: 'blueprint-runtime'},
    ]);
    const runtimeDependencies = plugin('designer-runtime').dependencies.map(d => d.service);
    assert.ok(!runtimeDependencies.some(service => ['projectLoading', 'designerModel', 'designerSession'].includes(service)));
    assert.deepEqual(plugin('designer-session').dependencies, [
        {service: 'designerRuntime', kind: 'required', provider: 'designer-runtime'},
        {service: 'designerProjectHost', kind: 'required', provider: 'designer-runtime'},
        {service: 'designerModel', kind: 'required', provider: 'designer-model'},
        {service: 'backendRequest', kind: 'required', provider: 'backend-request'},
    ]);
    assert.deepEqual(plugin('editor-canvas-settings').dependencies.find(d => d.service === 'editorShortcuts'),
        {service: 'editorShortcuts', kind: 'optional', provider: 'editor-shortcuts'});
});

test('the published layout contract keeps each scene and region typed', t => {
    const root = mkdtempSync(join(tmpdir(), 'datavisool-layout-contract-'));
    t.after(() => rmSync(root, {recursive: true, force: true}));
    createPluginProject(root);
    writeFileSync(join(root, 'src/layout.ts'), `
import type {PluginContext} from '@datavisool/sdk/plugin';
import type {LayoutService, LayoutPreferences} from '@datavisool/sdk/plugin/contracts/layout';
import type {BlueprintLayoutApi} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {EditorRegion, editorLayoutInterfaceVersion, type EditorLayoutApi} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {WorkbenchRouteViewProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';

declare module '@datavisool/sdk/plugin/contracts/layout' {
    interface LayoutScenes {
        reports: {readonly layoutId: string; setTitle(title: string): void};
    }
}

export async function checkContracts(layout: LayoutService, signal: AbortSignal) {
    const preferences: LayoutPreferences = {editor: ({projectId}) => projectId === 'demo' ? 'editor.columns' : undefined};
    const blueprint: BlueprintLayoutApi = await layout.openLayout('blueprint', {projectId: 'demo', signal});
    const workbench = layout.resolveLayout('workbench');
    const editor: EditorLayoutApi = await layout.openLayout('editor', {projectId: 'demo', signal});
    // @ts-expect-error Blueprint and editor pages render different views.
    const blueprintView: typeof blueprint.View = editor.View;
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

export function registerEditorToolbar(context: PluginContext) {
    const editor = context.editorLayout;
    // @ts-expect-error Only the layout owns editor UI registration.
    context.editorShell.registerView('toolbar', () => null);
    // @ts-expect-error A view must use a known editor region.
    editor.registerView('missing', () => null);
    return editor.registerView('toolbar', ({project}) => project.name ?? null, 'sample-toolbar');
}
`);
    execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], {cwd: root});
});
