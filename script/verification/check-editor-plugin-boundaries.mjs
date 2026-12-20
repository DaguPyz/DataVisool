/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createPluginSourceProgram, resolveServiceKey} from '../../datavisool-app/scripts/plugin-source-analysis.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sourceRoot = path.join(root, 'datavisool-app/src');
const require = createRequire(path.join(root, 'datavisool-app/package.json'));
const ts = require('typescript');
const pluginsRoot = path.join(sourceRoot, 'plugins');
const componentPluginsRoot = path.join(pluginsRoot, 'components');
const componentEntries = new Map([
    ['antd-base-area', 'plugin.ts'],
    ['antd-base-bar', 'plugin.ts'],
    ['antd-base-column', 'plugin.ts'],
    ['antd-base-line', 'plugin.ts'],
    ['antd-base-radial-bar', 'plugin.ts'],
    ['antd-base-rose', 'plugin.ts'],
    ['antd-gauge', 'plugin.ts'],
    ['antd-group-bar', 'plugin.ts'],
    ['antd-group-column', 'plugin.ts'],
    ['antd-group-rose', 'plugin.ts'],
    ['antd-liquid', 'plugin.ts'],
    ['antd-multi-line', 'plugin.ts'],
    ['antd-percent-area', 'plugin.ts'],
    ['antd-percent-bar', 'plugin.ts'],
    ['antd-percent-column', 'plugin.ts'],
    ['antd-pie', 'plugin.ts'],
    ['antd-radar', 'plugin.ts'],
    ['antd-range-bar', 'plugin.ts'],
    ['antd-range-column', 'plugin.ts'],
    ['antd-ring-progress', 'plugin.ts'],
    ['antd-scatter-bubble', 'plugin.ts'],
    ['antd-scatter-point', 'plugin.ts'],
    ['antd-stack-area', 'plugin.ts'],
    ['antd-stack-bar', 'plugin.ts'],
    ['antd-stack-column', 'plugin.ts'],
    ['antd-stack-rose', 'plugin.ts'],
    ['antd-step-line', 'plugin.ts'],
    ['antd-word-cloud', 'plugin.ts'],
    ['g2plot-custom', 'plugin.ts'],
    ['echarts', 'plugin.ts'],
    ['universal-code', 'plugin.ts'],
    ['a-map', 'plugin.ts'],
    ['maplibre-gis', 'plugin.ts'],
    ['base-button', 'plugin.ts'],
    ['base-color-block', 'plugin.ts'],
    ['3d-model', 'plugin.ts'],
    ['base-iframe', 'plugin.ts'],
    ['base-image', 'plugin.ts'],
    ['base-input', 'plugin.ts'],
    ['base-select', 'plugin.ts'],
    ['base-switch', 'plugin.ts'],
    ['base-tab', 'plugin.ts'],
    ['base-table', 'plugin.ts'],
    ['base-text', 'plugin.ts'],
    ['base-video', 'plugin.ts'],
    ['carousel', 'plugin.ts'],
    ['date-time', 'plugin.ts'],
    ['date-time-picker', 'plugin.ts'],
    ['digital-flipper', 'plugin.ts'],
    ['flv-player', 'plugin.ts'],
    ['four-angle-glow-border', 'plugin.ts'],
    ['hls-player', 'plugin.ts'],
    ['text-scroller', 'plugin.ts'],
]);
const entries = new Map([
    ...componentEntries,
    ['context-menu', 'contextMenuPlugin.tsx'],
    ['data-source', 'dataSourcePlugin.tsx'],
    ['designer-runtime', 'designerRuntimePlugin.ts'],
    ['designer-model', 'designerModelPlugin.ts'],
    ['designer-session', 'designerSessionPlugin.ts'],
    ['blueprint-runtime', 'blueprintRuntimePlugin.ts'],
    ['group-layer', 'groupLayerPlugin.ts'],
    ['loop-container', 'loopContainerPlugin.ts'],
    ['screen-reference', 'screenReferencePlugin.ts'],
    ['screen-fit', 'screenFitPlugin.ts'],
    ['project-loading', 'projectLoadingPlugin.ts'],
    ['edit-project-loader', 'editProjectLoaderPlugin.ts'],
    ['preview-project-loader', 'previewProjectLoaderPlugin.ts'],
    ['release-project-loader', 'releaseProjectLoaderPlugin.ts'],
    ['app-plugin-loader', 'appPluginLoaderPlugin.ts'],
    ['plugin-management', 'pluginManagementPlugin.tsx'],
    ['backend-request', 'backendRequestPlugin.ts'],
    ['project-preview', 'projectPreviewPlugin.tsx'],
    ['release-access', 'releaseAccessPlugin.tsx'],
    ['editor-layout', 'editorLayoutPlugin.tsx'],
    ['datavisool-editor', 'dataVisoolEditorPlugin.tsx'],
    ['editor-floating-layout', 'editorFloatingLayoutPlugin.ts'],
    ['editor-project-identity', 'editorProjectIdentityPlugin.ts'],
    ['editor-toolbar', 'editorToolbarPlugin.ts'],
    ['editor-project-actions', 'editorProjectActionsPlugin.ts'],
    ['editor-dock', 'editorDockPlugin.ts'],
    ['editor-edit-controls', 'editorEditControlsPlugin.tsx'],
    ['editor-zoom-controls', 'editorZoomControlsPlugin.tsx'],
    ['editor-project-status', 'editorProjectStatusPlugin.ts'],
    ['editor-history', 'editorHistoryPlugin.ts'],
    ['editor-canvas', 'editorCanvasPlugin.tsx'],
    ['editor-canvas-repair', 'editorCanvasRepairPlugin.ts'],
    ['editor-canvas-settings', 'editorCanvasSettingsPlugin.tsx'],
    ['editor-theme-settings', 'editorThemeSettingsPlugin.tsx'],
    ['editor-global-filter', 'editorGlobalFilterPlugin.tsx'],
    ['editor-project', 'editorProjectPlugin.ts'],
    ['editor-project-save', 'editorProjectSavePlugin.ts'],
    ['editor-project-auto-save', 'editorProjectAutoSavePlugin.ts'],
    ['editor-project-cover', 'editorProjectCoverPlugin.ts'],
    ['editor-project-release', 'editorProjectReleasePlugin.tsx'],
    ['editor-project-import', 'editorProjectImportPlugin.ts'],
    ['editor-project-export', 'editorProjectExportPlugin.ts'],
    ['editor-inspector', 'editorInspectorPlugin.tsx'],
    ['editor-shortcuts', 'editorShortcutsPlugin.tsx'],
    ['editor-blueprint-layout', 'editorBlueprintLayoutPlugin.ts'],
    ['editor-blueprint', 'editorBlueprintPlugin.tsx'],
    ['editor-blueprint-page-title', 'blueprintPageTitlePlugin.ts'],
    ['editor-blueprint-node-library', 'blueprintNodeLibraryPlugin.ts'],
    ['editor-blueprint-actions', 'blueprintActionsPlugin.ts'],
    ['editor-blueprint-page-tabs', 'blueprintPageTabsPlugin.tsx'],
    ['editor-blueprint-zoom-controls', 'blueprintZoomControlsPlugin.ts'],
    ['blueprint-node-global', 'blueprintGlobalNodePlugin.ts'],
    ['blueprint-node-condition', 'blueprintConditionNodePlugin.ts'],
    ['blueprint-node-logical-process', 'blueprintLogicalProcessNodePlugin.ts'],
    ['blueprint-node-visible', 'blueprintVisibleNodePlugin.ts'],
    ['blueprint-node-websocket', 'blueprintWebSocketNodePlugin.ts'],
    ['blueprint-node-mqtt', 'blueprintMqttNodePlugin.ts'],
    ['blueprint-node-timer', 'blueprintTimerNodePlugin.ts'],
    ['blueprint-node-popup-box', 'blueprintPopupBoxNodePlugin.ts'],
    ['editor-component-library', 'editorComponentLibraryPlugin.tsx'],
    ['editor-resource-library', 'editorResourceLibraryPlugin.tsx'],
    ['editor-layers', 'editorLayersPlugin.tsx'],
    ['editor-template-library', 'editorTemplateLibraryPlugin.tsx'],
    ['editor-variables', 'editorVariablesPlugin.tsx'],
    ['editor-subprojects', 'editorSubprojectsPlugin.tsx'],
    ['agent-tools', 'agentToolsPlugin.ts'],
    ['editor-ai', 'editorAiPlugin.tsx'],
]);
const bootstrap = path.join(sourceRoot, 'bootstrap/appPlugins.ts');
const entryFile = (plugin, entry) => path.join(componentEntries.has(plugin) ? componentPluginsRoot : pluginsRoot, plugin, entry);
const program = createPluginSourceProgram([bootstrap, ...Array.from(entries, ([plugin, entry]) => entryFile(plugin, entry))]);
const checker = program.getTypeChecker();
const failures = [];
const creationNames = new Map();
const contextMethods = new Set(['provide', 'get', 'getOptional', 'onRuntimeService', 'on', 'emit', 'onDispose', 'onStop']);
const visit = (node, inspect) => {
    inspect(node);
    ts.forEachChild(node, child => visit(child, inspect));
};
const relative = filename => path.relative(root, filename).split(path.sep).join('/');
for (const entry of fs.readdirSync(componentPluginsRoot, {withFileTypes: true})) {
    if (!entry.isDirectory() || !componentEntries.has(entry.name)) {
        failures.push(`Only built-in canvas component plugins belong here: ${relative(path.join(componentPluginsRoot, entry.name))}`);
    }
}
const walk = directory => fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(filename) : entry.isFile() ? [filename] : [];
});
const owner = filename => {
    const parts = path.relative(pluginsRoot, filename).split(path.sep);
    if (parts[0] === 'components') return parts.length > 2 ? parts[1] : undefined;
    return parts.length > 1 && parts[0] !== '..' ? parts[0] : undefined;
};
const resolveImport = (filename, specifier) => {
    const target = specifier.startsWith('@/') ? path.join(sourceRoot, specifier.slice(2))
        : specifier.startsWith('.') ? path.resolve(path.dirname(filename), specifier) : undefined;
    if (!target) return;
    const base = target.replace(/\?.*$/, '');
    return [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]
        .find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
};

// Follow emitted imports, including re-exports, so a barrel cannot eagerly pull
// the canvas core into application startup. Type-only edges emit no runtime code.
const startupSources = new Set();
const inspectStartup = filename => {
    if (startupSources.has(filename) || !/\.[cm]?[jt]sx?$/.test(filename)) return;
    startupSources.add(filename);
    const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true);
    for (const statement of source.statements) {
        if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
        if (!statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier) || statement.isTypeOnly) continue;
        if (ts.isImportDeclaration(statement) && statement.importClause) {
            const clause = statement.importClause;
            if (clause.isTypeOnly) continue;
            const named = clause.namedBindings;
            if (!clause.name && named && ts.isNamedImports(named)
                && named.elements.length && named.elements.every(item => item.isTypeOnly)) continue;
        }
        if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)
            && statement.exportClause.elements.length && statement.exportClause.elements.every(item => item.isTypeOnly)) continue;
        const target = resolveImport(filename, statement.moduleSpecifier.text);
        if (target) inspectStartup(target);
    }
};
inspectStartup(bootstrap);
for (const filename of startupSources) {
    const plugin = owner(filename);
    const blueprintFeature = plugin?.startsWith('blueprint-node-') || plugin?.startsWith('editor-blueprint-');
    if (blueprintFeature && path.basename(filename) !== entries.get(plugin))
        failures.push(`Blueprint plugin implementation must load on demand: ${relative(filename)}`);
    if (componentEntries.has(plugin) && filename !== entryFile(plugin, componentEntries.get(plugin))
        && !['tableCarousel.ts', 'dateTimeFormat.ts'].includes(path.basename(filename)))
        failures.push(`Canvas component views and configuration must load on demand: ${relative(filename)}`);
    if (plugin === 'editor-canvas-repair' && path.basename(filename) !== entries.get(plugin))
        failures.push(`Canvas repair implementation must load on demand: ${relative(filename)}`);
    if (plugin === 'screen-fit' && path.basename(filename) !== entries.get(plugin))
        failures.push(`Screen fit implementation must load on demand: ${relative(filename)}`);
    if (plugin === 'editor-project-cover' && path.basename(filename) !== entries.get(plugin))
        failures.push(`Project cover dialog must load on demand: ${relative(filename)}`);
    if (plugin === 'editor-project-release' && path.basename(filename) !== entries.get(plugin))
        failures.push(`Project release implementation must load on demand: ${relative(filename)}`);
    if (['editor-canvas-settings', 'editor-theme-settings', 'editor-global-filter'].includes(plugin)
        && path.basename(filename) !== entries.get(plugin))
        failures.push(`Workspace settings dialog must load on demand: ${relative(filename)}`);
    const canvasPath = path.relative(path.join(sourceRoot, 'plugins/editor-canvas'), filename).split(path.sep).join('/');
    if (/^(editorCanvasRuntime\.tsx|history\/|state\/|viewport\/ViewportStore\.ts)/.test(canvasPath))
        failures.push(`Canvas runtime must load on demand instead of at startup: ${relative(filename)}`);
}

for (const [plugin, entry] of entries) {
    const filename = entryFile(plugin, entry);
    const source = program.getSourceFile(filename);
    if (!source) { failures.push(`Missing plugin entry: ${relative(filename)}`); continue; }
    const exports = source.statements.filter(statement => ts.isExportDeclaration(statement)
        || ts.isExportAssignment(statement)
        || statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword));
    if (exports.length !== 1 || !ts.isFunctionDeclaration(exports[0])
        || !/^create\w+Plugin$/.test(exports[0].name?.text ?? '')) {
        failures.push(`${relative(filename)} must export exactly one plugin creation function`);
        continue;
    }
    creationNames.set(plugin, exports[0].name.text);
    const metadata = exports[0].body?.statements.find(ts.isReturnStatement)?.expression;
    if (!metadata || !ts.isObjectLiteralExpression(metadata)) {
        failures.push(`${relative(filename)} must return its declared plugin metadata`);
        continue;
    }
    const property = name => metadata.properties.find(item => ts.isPropertyAssignment(item) && item.name?.getText(source) === name)?.initializer;
    const id = property('id');
    if (!id || !ts.isStringLiteral(id) || id.text !== plugin)
        failures.push(`${relative(filename)} must declare plugin id '${plugin}'`);
    const declaration = (name, optional = false) => {
        const values = property(name);
        if (!values && optional) return new Set();
        if (!values || !ts.isArrayLiteralExpression(values)) {
            failures.push(`${relative(filename)} must declare ${name} as a service key list`);
            return new Set();
        }
        const names = [];
        for (const item of values.elements) {
            const service = resolveServiceKey(checker, item);
            if (service) names.push(service.name);
            else failures.push(`${relative(filename)} must use an SDK service key in ${name}: ${item.getText(source)}`);
        }
        if (new Set(names).size !== names.length) failures.push(`${relative(filename)} has duplicate ${name} entries`);
        return new Set(names);
    };
    const required = declaration('requires');
    const runtime = declaration('runtimeRequires', true);
    const provided = declaration('provides');
    const declared = new Set([...required, ...provided]);
    let componentRegistrations = 0;
    const checkService = (name, node) => {
        if (contextMethods.has(name) || declared.has(name)) return;
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        failures.push(`${relative(filename)}:${line} reads undeclared service '${name}'`);
    };
    visit(source, node => {
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
            && node.expression.name.text === 'registerReactComponent') componentRegistrations++;
        if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'context')
            checkService(node.name.text, node);
        if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'context'
            && node.argumentExpression && ts.isStringLiteral(node.argumentExpression)) checkService(node.argumentExpression.text, node);
        if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name)
            && node.initializer && ts.isIdentifier(node.initializer) && node.initializer.text === 'context') {
            node.name.elements.forEach(item => checkService((item.propertyName ?? item.name).getText(source), item));
        }
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
            && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'context'
            && ['get', 'getOptional', 'onRuntimeService', 'provide'].includes(node.expression.name.text)) {
            const service = resolveServiceKey(checker, node.arguments[0]);
            const method = node.expression.name.text;
            const allowed = method === 'provide' ? provided : method === 'get' ? declared : runtime;
            if (!service || !allowed.has(service.name))
                failures.push(`${relative(filename)} calls context.${node.expression.name.text} without a declared SDK service key`);
        }
    });
    if (componentEntries.has(plugin) && componentRegistrations !== 1)
        failures.push(`${relative(filename)} must register one declarative canvas component`);
}

const bootstrapSource = ts.createSourceFile(bootstrap, fs.readFileSync(bootstrap, 'utf8'), ts.ScriptTarget.Latest, true);
const appFactory = bootstrapSource.statements.find(statement => ts.isFunctionDeclaration(statement) && statement.name?.text === 'createAppPlugins');
const selected = appFactory?.body?.statements.find(ts.isReturnStatement)?.expression;
for (const [plugin, entry] of entries) {
    const imports = bootstrapSource.statements.filter(statement => ts.isImportDeclaration(statement)
        && resolveImport(bootstrap, statement.moduleSpecifier.text) === entryFile(plugin, entry));
    const bindings = imports.flatMap(statement => statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings)
        ? [...statement.importClause.namedBindings.elements] : []);
    const binding = bindings.find(item => (item.propertyName ?? item.name).text === creationNames.get(plugin));
    const count = selected && ts.isArrayLiteralExpression(selected) && binding
        ? selected.elements.filter(item => ts.isCallExpression(item) && ts.isIdentifier(item.expression) && item.expression.text === binding.name.text).length : 0;
    if (imports.length !== 1 || bindings.length !== 1 || count !== 1)
        failures.push(`${relative(bootstrap)} must import and select '${plugin}' exactly once through its creation function`);
}

for (const filename of walk(sourceRoot).filter(filename => /\.[cm]?[jt]sx?$/.test(filename))) {
    const content = fs.readFileSync(filename, 'utf8');
    const importer = owner(filename);
    if (componentEntries.has(importer) && /(?:Definition|Controller)\.tsx?$|^component\.ts$/.test(path.basename(filename)))
        failures.push(`Canvas component declarations belong in plugin.ts and instances come from React refs: ${relative(filename)}`);
    if (entries.has(importer) && importer !== 'designer-runtime') {
        const source = ts.createSourceFile(filename, content, ts.ScriptTarget.Latest, true);
        visit(source, node => {
            if ((!ts.isIdentifier(node) && !ts.isStringLiteral(node)) || node.text !== 'DATAVISOOL_ENV') return;
            const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
            failures.push(`${relative(filename)}:${line} accesses the global component compatibility environment instead of a declared capability`);
        });
    }
    for (const reference of ts.preProcessFile(content, true, true).importedFiles) {
        const target = resolveImport(filename, reference.fileName);
        const provider = target && owner(target);
        if (!provider || provider === importer || (!entries.has(provider) && !entries.has(importer))) continue;
        const entry = entries.has(provider) && entryFile(provider, entries.get(provider));
        if (filename === bootstrap && target === entry) continue;
        const line = content.slice(0, reference.pos).split('\n').length;
        failures.push(`${relative(filename)}:${line} imports private ${provider} source ${relative(target)}`);
    }
}

const legacy = path.join(sourceRoot, 'designer');
if (fs.existsSync(legacy)) {
    for (const filename of walk(legacy)) {
        failures.push(`Editor implementation still outside its plugin: ${relative(filename)}`);
    }
}

if (failures.length) {
    console.error(`Editor plugin boundary verification failed (${failures.length} findings):`);
    failures.forEach(failure => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log(`Verified ${entries.size} editor, runtime and project view plugin entries, production selection, service declarations, source imports and legacy directory ownership.`);
}
