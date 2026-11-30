/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
import {createPluginList} from '../src/visloom/PluginList.ts';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
const configFile = path.join(appRoot, 'tsconfig.json');
const startupFile = path.join(appRoot, 'src/bootstrap/appPlugins.ts');
const sdkSource = path.resolve(appRoot, '../datavisool-sdk/src');
const pluginSource = path.join(sdkSource, 'plugin');
const pluginContractFile = path.join(pluginSource, 'Plugin.ts');
const serviceContractFile = path.join(sdkSource, 'plugin.ts');
const pluginContracts = path.join(pluginSource, 'contracts');
export const pluginOutlineFile = fileURLToPath(new URL('../../datavisool-doc/一切皆插件改造大纲.md', import.meta.url));
const inventoryFile = fileURLToPath(new URL('../../datavisool-doc/系统内置插件清单.md', import.meta.url));
const capabilityDescriptionsFile = fileURLToPath(new URL('./plugin-capability-descriptions.json', import.meta.url));

const topic = 'develop/plugins';
const articlePath = id => '/docs/zh-cn/' + id;
const inline = value => '`' + value + '`';
const link = (title, id) => '[' + title + '](' + articlePath(id) + ')';
const code = source => ['```ts', source, '```'].join('\n');
const list = values => values.join('、') || '—';
const row = (...cells) => '| ' + cells.join(' | ') + ' |';
const englishTerms = new Map(Object.entries({
    ai: 'AI', api: 'API', ui: 'UI', i18n: 'Internationalization',
    mqtt: 'MQTT', websocket: 'WebSocket', datavisool: 'DataVisool',
}));

function fail(node, message) {
    const source = node?.getSourceFile();
    const line = source && source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    const location = source ? path.relative(appRoot, source.fileName) + ':' + line : '插件清单';
    throw new Error(location + ' 无法生成插件文档。' + message);
}

function read(node, isExpected, expected) {
    while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node))) {
        node = node.expression;
    }
    if (!node || !isExpected(node)) fail(node, '需要' + expected + '。');
    return node;
}

function declaration(checker, name) {
    let symbol = checker.getSymbolAtLocation(name);
    if (symbol && (symbol.flags & ts.SymbolFlags.Alias)) symbol = checker.getAliasedSymbol(symbol);
    return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
}

function returned(factory) {
    const returns = factory.body?.statements.filter(ts.isReturnStatement);
    if (returns?.length !== 1) fail(factory, '需要一个静态返回声明。');
    return returns[0].expression;
}

function property(node, name, optional = false) {
    const object = read(node, ts.isObjectLiteralExpression, '对象声明');
    const property = object.properties.find(prop => ts.isPropertyAssignment(prop)
        && (ts.isIdentifier(prop.name) || ts.isStringLiteralLike(prop.name)) && prop.name.text === name);
    if (!property && !optional) fail(object, '缺少 ' + name + '。');
    return property?.initializer;
}

const literal = node => read(node, ts.isStringLiteralLike, '字符串字面量').text;
const array = node => read(node, ts.isArrayLiteralExpression, '数组声明').elements;
const hasTag = (node, tag) => ts.getJSDocTags(node).some(doc => doc.tagName.text === tag);

function inventoryNames() {
    const rows = readFileSync(inventoryFile, 'utf8').matchAll(/^\| ([^|\r\n]+) \| `([^`]+)` \|/gm);
    return new Map(Array.from(rows, ([, name, id]) => [id, name.split('（')[0].trim()]));
}

function englishPluginName(id) {
    return id.split('-').filter(Boolean).map((word, index) => {
        if (englishTerms.has(word)) return englishTerms.get(word);
        return index ? word : word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ') || id;
}

function compileSources() {
    const config = ts.getParsedCommandLineOfConfigFile(configFile, {}, {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic(diagnostic) {
            throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
        },
    });
    if (config.errors.length) {
        throw new Error(config.errors.map(error => ts.flattenDiagnosticMessageText(error.messageText, '\n')).join('\n'));
    }
    return ts.createProgram([startupFile, ...ts.sys.readDirectory(pluginContracts, ['.ts'])], {
        ...config.options,
        paths: {
            ...config.options.paths,
            '@datavisool/sdk/plugin': [serviceContractFile],
            '@datavisool/sdk/plugin/contracts/*': [path.join(pluginContracts, '*.ts')],
        },
    });
}

function collectTypes(checker, roots, watchFiles, factoryFile) {
    const collected = new Set();

    function visit(node) {
        if (ts.isTypeReferenceNode(node)) {
            const type = declaration(checker, node.typeName);
            if (type && (ts.isInterfaceDeclaration(type) || ts.isTypeAliasDeclaration(type) || ts.isEnumDeclaration(type))) {
                const file = type.getSourceFile().fileName;
                if ((file === factoryFile || file === serviceContractFile || file.startsWith(pluginSource + path.sep))
                    && !collected.has(type)) {
                    collected.add(type);
                    watchFiles.add(file);
                    visit(type);
                }
            }
        }
        ts.forEachChild(node, visit);
    }

    for (const root of roots) if (root) visit(root);
    return [...collected].map(type => type.getText()).join('\n\n');
}

function publicRoutes(factory) {
    return factory.getSourceFile().statements
        .filter(statement => ts.isVariableStatement(statement) && hasTag(statement, 'publicRoutes'))
        .flatMap(statement => statement.declarationList.declarations.flatMap(routeList => [...array(routeList.initializer)]))
        .map(route => ({id: literal(property(route, 'id')), path: literal(property(route, 'path'))}));
}

function readOutlineSection(source, heading) {
    const lines = source.split(/\r?\n/);
    const start = lines.indexOf(heading);
    if (start < 0) throw new Error('插件改造大纲缺少章节 ' + heading);
    const level = heading.indexOf(' ');
    const end = lines.findIndex((line, index) => index > start && /^#{1,6} /.test(line) && line.indexOf(' ') <= level);
    return lines.slice(start + 1, end < 0 ? undefined : end)
        .join('\n').replace(/\[[^\]\n]+\]\(\/Users\/[^)\n]+\)/g, '').trim();
}

function makeArticle(id, title, depth, sections) {
    return {
        meta: {id, title, path: articlePath(id), sourcePath: id + '.md', depth},
        markdown: ['# ' + title, ...sections].join('\n\n') + '\n',
    };
}

/** Read the declarations used at startup and validate them with the kernel's dependency checks. */
export function createPluginDocArticlesByLocale() {
    const program = compileSources();
    return {
        'zh-CN': createPluginDocArticles('zh-CN', program),
        'en-US': createPluginDocArticles('en-US', program),
    };
}

export function createPluginDocArticles(locale = 'zh-CN', program = compileSources()) {
    const english = locale === 'en-US';
    const checker = program.getTypeChecker();
    const startup = program.getSourceFile(startupFile);
    const watchFiles = new Set([startupFile, configFile, pluginContractFile, serviceContractFile, pluginOutlineFile, inventoryFile, capabilityDescriptionsFile]);
    const createAppPlugins = startup.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'createAppPlugins');
    if (!createAppPlugins) fail(startup, '缺少 createAppPlugins。');
    const serviceContract = program.getSourceFile(serviceContractFile)?.statements
        .find(node => ts.isInterfaceDeclaration(node) && node.name.text === 'PluginServices');
    if (!serviceContract) throw new Error('缺少 Visloom 的 PluginServices 公开接口。');
    const services = checker.getTypeAtLocation(serviceContract);

    function readService(reference) {
        const name = literal(reference);
        const member = services.getProperty(name)?.valueDeclaration;
        if (!member || !ts.isPropertySignature(member) || !member.type) {
            fail(reference, 'PluginServices 缺少能力类型 ' + name + '。');
        }
        const file = member.getSourceFile().fileName;
        watchFiles.add(file);
        return {name, file, type: member.type};
    }

    const descriptors = array(returned(createAppPlugins)).map(expression => {
        const call = read(expression, ts.isCallExpression, '插件工厂调用');
        const factory = read(declaration(checker, call.expression), ts.isFunctionDeclaration, '插件工厂声明');
        const spec = returned(factory);
        watchFiles.add(factory.getSourceFile().fileName);
        const optionalServices = field => {
            const value = property(spec, field, true);
            return value ? array(value).map(literal) : [];
        };
        return {
            factory,
            id: literal(property(spec, 'id')),
            version: literal(property(spec, 'version')),
            requires: array(property(spec, 'requires')).map(readService),
            optionalRequires: optionalServices('optionalRequires'),
            deferredOptionalRequires: optionalServices('deferredOptionalRequires'),
            provides: array(property(spec, 'provides')).map(readService),
        };
    });
    const pluginList = createPluginList(descriptors.map(({id, version, requires, optionalRequires, deferredOptionalRequires, provides}) => ({
        id,
        version,
        requires: requires.map(service => service.name),
        optionalRequires,
        deferredOptionalRequires,
        provides: provides.map(service => service.name),
        activate() {},
    })));

    const providers = new Map();
    for (const plugin of pluginList) {
        for (const name of plugin.provides) providers.set(name, plugin.id);
    }
    const pilot = new Map(descriptors.filter(({factory}) => hasTag(factory, 'pluginDocs')).map(spec => [spec.id, spec]));
    const overview = makeArticle(topic, english ? 'Plugin dependency explorer' : '插件依赖查询', 0, [
        english
            ? 'Search by plugin ID, name or capability. Drag the canvas to explore. Select a node to expand its branch outward, and select it again to collapse that branch.'
            : '按插件 ID、名称或能力搜索。拖动画布浏览，点击节点向外展开一层，再次点击可收起该分支。',
    ]);
    overview.meta.title = english ? 'Plugin Development' : '插件开发';
    const names = inventoryNames();
    const capabilityDescriptions = JSON.parse(readFileSync(capabilityDescriptionsFile, 'utf8'));
    const dependencies = (services, kind) => Array.from(services, service => ({
        service, kind, provider: providers.get(service),
    }));
    overview.plugins = pluginList.map(plugin => ({
        id: plugin.id,
        name: english ? englishPluginName(plugin.id) : names.get(plugin.id) ?? plugin.id,
        version: plugin.version,
        provides: Array.from(plugin.provides, id => ({
            id, description: capabilityDescriptions[id]?.[locale],
        })),
        dependencies: [
            ...dependencies(plugin.requires, 'required'),
            ...dependencies(plugin.optionalRequires, 'optional'),
            ...dependencies(plugin.deferredOptionalRequires, 'deferred'),
        ],
        docPath: pilot.has(plugin.id) ? articlePath(topic + '/' + plugin.id) : undefined,
    }));

    const outline = readFileSync(pluginOutlineFile, 'utf8');
    const pluginContract = program.getSourceFile(pluginContractFile).statements
        .find(node => ts.isInterfaceDeclaration(node) && node.name.text === 'Plugin');
    if (!pluginContract) throw new Error('缺少 Visloom 的 Plugin 公开接口。');
    const englishBoundaries = [
        '1. **Ownership.** A plugin is an independent code unit. It owns the pages, dedicated components, business logic, private state, styles, resources, and lifecycle cleanup needed for its responsibilities.',
        '2. **Single entry point.** A plugin exposes only one factory function to the application entry point. The entry point calls it to obtain the plugin instance, then registers that instance with the kernel.',
        '3. **Declared dependencies.** Dependencies between plugins are limited to public contracts. A plugin declares required capabilities in `requires` and capabilities it provides in `provides`; the kernel checks these dependencies before activation.',
        '4. **Communication and contracts.** The kernel uses plugin context to register and retrieve capabilities and to publish and subscribe to events. A provider declares its service name and interface in a public contract; a consumer declares the dependency and calls it through the matching context property. The publisher defines and owns event data and identifiers. Keep public contracts outside plugin implementation directories. Call a capability to perform an operation and obtain its result; publish an event to notify others that a change occurred.',
        '5. **Sharing boundaries.** Plugins may directly reuse general-purpose libraries such as request and encryption utilities. A clearly identified owner maintains business state shared across plugins; other plugins access it through public capabilities.',
        '',
        '## Prohibited Practices',
        '- Do not expose source entry points other than a plugin factory. Do not import modules from another plugin implementation directory, including its factory, or reference those modules indirectly through a public module.',
        '- Do not place plugin-specific pages, resources, or business logic outside the plugin implementation directory. Do not maintain shared business state in the kernel, public contract modules, or general-purpose libraries.',
        '- Do not use a required capability without declaring it in `requires`, or replace dependency declarations with a fixed startup order.',
        '- Do not bypass the kernel for cross-plugin communication, for example by using globals, shared singletons, or a custom event bus to call another plugin or exchange data.',
        '- Do not directly read or write state, caches, or persisted data owned by another plugin.',
        '- Do not use an event in place of a capability call when the caller needs the operation result.',
    ].join('\n');
    const englishCleanup = [
        'Clean up the memory, storage, and other resources a plugin depends on when the application or plugin stops.',
        '1. **Check dependencies.** Refuse to stop a plugin on its own while another plugin depends on it. When stopping the application, stop consumers before providers.',
        '2. **Prepare to stop.** Pause new user actions and event delivery. Wait for running tasks to finish or cancel them, then handle unsaved changes. If the user cancels or saving fails, restore operations and preserve the editing state.',
        '3. **Withdraw entry points.** Remove menus, panels, shortcuts, and other entry points registered by the plugin; wait for the UI to unmount. If withdrawal fails, keep services and data available so it can be retried.',
        '4. **Release resources.** Call `deactivate` to clean up timers, external listeners, network connections, rendered objects, and temporary caches. Preserve project files and user settings through their save flows.',
        '5. **Clear kernel records.** The kernel removes provider registrations, event subscriptions, and dependency records, invalidating the plugin context. If cleanup fails for one resource, continue cleaning up the rest and report the combined errors afterward.',
    ].join('\n');
    const design = makeArticle(topic + '/design', english ? 'Plugin Design Rules' : '插件设计规范', 1, [
        english ? '## Plugin Declaration' : '## 插件声明',
        code(pluginContract.getText()),
        english ? '## Content Boundaries' : '## 内容边界',
        english ? englishBoundaries : readOutlineSection(outline, '# 二、插件的内容边界'),
        english ? '## Stop and Cleanup' : '## 停用清理',
        english ? englishCleanup : readOutlineSection(outline, '## 1.5 停用清理'),
    ]);

    const englishSummaries = {
        i18n: 'Manages the interface language and translation catalog. Other plugins use `i18n` to translate text and subscribe to language changes.',
        router: 'Assembles pages registered by plugins and provides in-app navigation and the current location. Plugins declare the `router` dependency before using `ctx.router`.',
        login: 'Provides the workbench sign-in entry point. After sign-in, it stores the session through the session capability and navigates to the host-selected page. On shutdown, it cancels an in-flight sign-in request and removes its route registrations.',
        'layout-dispatcher': 'Validates layout registrations at startup. When a page opens, it selects a layout for that visit and releases the instance when the page leaves.',
        'home-layout': 'Registers the built-in `workbench.classic` fallback. It places the sidebar regions and manages the content transition.',
        'editor-layout': 'Registers editor layouts and feature views, then renders the registered views in the regions of the selected layout.',
        'editor-floating-layout': 'Registers the built-in `editor.floating` fallback. It places the editor controls over the canvas and measures the space covered by open panels.',
        'workbench-route': 'Registers the flat workbench route, resolves the current page key and aliases, and supplies the selected layout with the page view.',
        'workbench-logo': 'Contributes the Logo to the selected workbench layout, refreshes it when the brand images change, and falls back to default images.',
        'workbench-account': 'Contributes the account view to the selected workbench layout, displays the current user, accepts account menu entries, and handles sign-out.',
        'web-update': 'Shows Web updates to system administrators at the application root while they are in the workbench. Leaving the workbench or changing sessions cancels pending requests.',
        'global-message': 'Mounts the global message view, provides notifications and dismissible progress messages, and clears them when stopped.',
        'global-modal': 'Mounts the global modal view and provides operations to open and close shared dialogs. It clears the dialogs when stopped.',
        navigation: 'Reads menu entries from `workbenchPages`, filters them by user role, and highlights the current page key.',
        console: 'Shows project, resource, and release summaries on the workbench home page and provides an entry point for creating a project.',
        'project-creation': 'Opens the project creation dialog for workbench entry points, validates and submits the request, and returns the new project ID.',
        'project-list': 'Displays and manages the project list, including search, pagination, project maintenance, and entry points to the designer.',
        'project-setting': 'Registers the workbench project settings page and uses the project ID from the URL to display the dynamic scripts tab.',
    };

    const details = [...pilot.values()].map(({id, version, factory, requires, provides}) => {
        const summary = english ? englishSummaries[id] : ts.displayPartsToString(checker.getSymbolAtLocation(factory.name).getDocumentationComment(checker));
        const type = checker.getSignatureFromDeclaration(factory);
        const signature = 'function ' + factory.name.getText() + checker.signatureToString(type, factory) + ';';
        const factoryTypes = collectTypes(checker, factory.parameters.map(parameter => parameter.type), watchFiles, factory.getSourceFile().fileName);
        const relationships = [
            ...requires.map(({name}) => row(english ? 'Requires' : '依赖', inline(name), inline(providers.get(name)))),
            ...provides.map(({name}) => row(english ? 'Provides' : '提供', inline(name),
                list(pluginList.filter(plugin => plugin.requires.has(name)).map(plugin => inline(plugin.id))),
            )),
        ];
        const views = [english ? '## Factory Signature' : '## 工厂签名', code([signature, factoryTypes].filter(Boolean).join('\n\n'))];
        if (id === 'home-layout' || id === 'editor-floating-layout') {
            const workbench = id === 'home-layout';
            const contractName = workbench ? 'workbenchLayout' : 'editorLayout';
            const apiName = workbench ? 'WorkbenchLayoutApi' : 'EditorLayoutApi';
            const sceneName = workbench ? (english ? 'Workbench' : '工作台') : (english ? 'Editor' : '主编辑器');
            const contract = program.getSourceFile(path.join(pluginContracts, contractName + '.ts'));
            const api = contract?.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === apiName);
            if (!api) throw new Error('缺少 ' + apiName + ' 公开接口。');
            watchFiles.add(contract.fileName);
            views.push(
                '## ' + sceneName + (english ? ' Scene Contract' : '场景契约'),
                inline('@datavisool/sdk/plugin/contracts/' + contractName),
                code([api.getText(), collectTypes(checker, api.members, watchFiles)].filter(Boolean).join('\n\n')),
            );
        }
        const routes = publicRoutes(factory);
        if (routes.length) {
            views.unshift(english ? '## Public Routes' : '## 公开路由', [
                row(english ? 'Route ID' : '路由 ID', english ? 'Path' : '访问路径'), row('---', '---'), ...routes.map(route => row(inline(route.id), inline(route.path))),
            ].join('\n'));
        }
        /** @type {[string, typeof provides][]} */
        const interfaceGroups = [
            [english ? 'Provided Interfaces' : '提供的接口', provides],
            [english ? 'Required Interfaces' : '依赖的接口', requires],
        ];
        for (const [heading, capabilities] of interfaceGroups) {
            if (!capabilities.length) continue;
            views.push('## ' + heading);
            for (const {name, file, type} of capabilities) {
                views.push('### ' + inline(name));
                const contract = path.basename(file, '.ts');
                views.push((english ? 'Context property ' : '上下文属性 ') + inline('ctx.' + name) + ' · ' + inline('@datavisool/sdk/plugin/contracts/' + contract));
                views.push(code(collectTypes(checker, [type], watchFiles) || type.getText()));
            }
        }
        const capabilityTable = relationships.length ? [
            english ? '## Capabilities and Related Plugins' : '## 能力与关联插件',
            [row(english ? 'Relationship' : '关系', english ? 'Capability' : '能力', english ? 'Related Plugins' : '关联插件'), row('---', '---', '---'), ...relationships].join('\n'),
        ] : [];
        return makeArticle(topic + '/' + id, id, 1, [
            summary,
            (english ? 'Plugin version ' : '插件版本 ') + inline(version),
            ...capabilityTable,
            ...views,
            english ? '## Design Rules' : '## 设计规范',
            link(english ? 'Read the unified plugin design rules' : '查看统一的插件规范', topic + '/design'),
        ]);
    });

    return {articles: [overview, design, ...details], watchFiles};
}
