/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {parse, type Declaration, type Identifier, type Literal, type Node, type Pattern} from 'acorn';
import {pluginHostModules, validatePackagePath, validatePluginManifest, type PluginManifest} from '../plugin-package.js';

type Binding = {local: string} | {source: string, name: string} | {value: 'possible-function' | 'non-function'};
interface ModuleBindings {
    locals: Map<string, Binding>;
    exports: Map<string, Binding>;
    stars: string[];
}

const possible: Binding = {value: 'possible-function'};
const nonFunction: Binding = {value: 'non-function'};
const nameOf = (node: Identifier | Literal) => node.type === 'Identifier' ? node.name : String(node.value);

function expression(node: Node): Binding {
    switch (node.type) {
        case 'Identifier': return {local: (node as Identifier).name};
        case 'Literal': case 'ObjectExpression': case 'ArrayExpression': case 'ClassDeclaration': case 'ClassExpression':
        case 'TemplateLiteral': case 'UnaryExpression': case 'BinaryExpression': return nonFunction;
        default: return possible; // Calls and other computed values are checked after native ESM import.
    }
}

function addDeclaration(module: ModuleBindings, node: Declaration, exported: boolean) {
    const add = (name: string, binding: Binding) => {
        module.locals.set(name, binding);
        if (exported) module.exports.set(name, {local: name});
    };
    if (node.type !== 'VariableDeclaration') {
        add(node.id.name, expression(node));
        return;
    }
    function addPattern(pattern: Pattern) {
        switch (pattern.type) {
            case 'Identifier': add(pattern.name, possible); break;
            case 'RestElement': addPattern(pattern.argument); break;
            case 'AssignmentPattern': addPattern(pattern.left); break;
            case 'ArrayPattern': pattern.elements.forEach(part => { if (part) addPattern(part); }); break;
            case 'ObjectPattern': pattern.properties.forEach(part => addPattern(part.type === 'RestElement' ? part.argument : part.value as Pattern)); break;
        }
    }
    for (const item of node.declarations) {
        if (item.id.type === 'Identifier') {
            add(item.id.name, node.kind === 'const' && item.init ? expression(item.init) : possible);
        } else {
            addPattern(item.id);
        }
    }
}

function readBindings(source: string, resolve: (specifier: string) => string): ModuleBindings {
    const module: ModuleBindings = {locals: new Map(), exports: new Map(), stars: []};
    for (const item of parse(source, {sourceType: 'module', ecmaVersion: 'latest'}).body) {
        switch (item.type) {
            case 'ExportNamedDeclaration': {
                if (item.declaration) addDeclaration(module, item.declaration, true);
                const from = item.source && resolve(String(item.source.value));
                for (const spec of item.specifiers) {
                    const name = nameOf(spec.local);
                    module.exports.set(nameOf(spec.exported), from ? {source: from, name} : {local: name});
                }
                break;
            }
            case 'ExportAllDeclaration': {
                const from = resolve(String(item.source.value));
                if (item.exported) module.exports.set(nameOf(item.exported), nonFunction);
                else module.stars.push(from);
                break;
            }
            case 'ExportDefaultDeclaration': {
                const node = item.declaration;
                module.exports.set('default', expression(node));
                if ((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id) {
                    module.locals.set(node.id.name, expression(node));
                }
                break;
            }
            case 'ImportDeclaration': {
                const from = resolve(String(item.source.value));
                for (const spec of item.specifiers) {
                    module.locals.set(spec.local.name, spec.type === 'ImportNamespaceSpecifier' ? nonFunction :
                        {source: from, name: spec.type === 'ImportSpecifier' ? nameOf(spec.imported) : 'default'});
                }
                break;
            }
            case 'VariableDeclaration': case 'FunctionDeclaration': case 'ClassDeclaration':
                addDeclaration(module, item, false);
        }
    }
    return module;
}

function checkLifecycle(entry: string, files: Set<string>, readText: (path: string) => string) {
    const modules = new Map<string, ModuleBindings>();
    function resolve(from: string, specifier: string) {
        if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
            if (!pluginHostModules.includes(specifier)) throw new Error(`未打包的模块 '${specifier}'`);
            return specifier;
        }
        const parts = from.split('/').slice(0, -1);
        for (const part of specifier.split('/')) {
            if (part === '.') continue;
            if (part === '..') {
                if (!parts.length) throw new Error(`模块路径超出插件包：${specifier}`);
                parts.pop();
            } else parts.push(part);
        }
        const path = parts.join('/');
        if (!files.has(path)) throw new Error(`缺少模块 '${path}'`);
        return './' + path;
    }

    // Follow aliases, named re-exports and export * without executing uploaded code.
    function lookup(path: string, name: string, local: boolean, seen: Set<string>): string | undefined {
        if (!path.startsWith('./')) {
            // Host modules do not export plugin lifecycle hooks.
            return name === 'activate' || name === 'deactivate' ? undefined : 'host:' + path + ':' + name;
        }
        const key = JSON.stringify([path, name, local]);
        if (seen.has(key)) return undefined;
        seen.add(key);
        const file = path.slice(2);
        let module = modules.get(path);
        if (!module) {
            module = readBindings(readText(file), specifier => resolve(file, specifier));
            modules.set(path, module);
        }
        const binding = (local ? module.locals : module.exports).get(name);
        if (binding && 'local' in binding) return lookup(path, binding.local, true, seen);
        if (binding && 'source' in binding) return lookup(binding.source, binding.name, false, seen);
        if (binding && 'value' in binding) {
            if (binding.value === 'non-function') throw new Error(`生命周期导出 '${name}' 必须是函数`);
            return key;
        }
        if (local || name === 'default') return undefined;
        const candidates = new Set(module.stars.map(from => lookup(from, name, false, seen)).filter(Boolean));
        if (candidates.size > 1) throw new Error(`入口的导出 '${name}' 有歧义`);
        return candidates.values().next().value;
    }
    if (!lookup('./' + entry, 'activate', false, new Set())) throw new Error('入口必须具名导出 activate 函数');
    if (!lookup('./' + entry, 'deactivate', false, new Set()) && modules.get('./' + entry)?.exports.has('deactivate')) {
        throw new Error('入口的 deactivate 必须是函数');
    }
}

/** Both ZIP readers pass original member names (including explicit directories and duplicates). */
export function validatePluginArchive(paths: string[], readText: (path: string) => string): PluginManifest {
    const files = new Set<string>();
    const directories = new Set<string>();
    const members = new Set<string>();
    for (const member of paths) {
        const path = member.replace(/\/$/, '');
        validatePackagePath(path);
        if (members.has(member)) throw new Error(`ZIP 路径重复：${member}`);
        members.add(member);
        (member.endsWith('/') ? directories : files).add(path);
        for (let end = path.lastIndexOf('/'); end >= 0; end = path.lastIndexOf('/', end - 1)) {
            directories.add(path.slice(0, end));
        }
    }
    for (const path of files) {
        if (directories.has(path)) throw new Error(`ZIP 文件与目录重名：${path}`);
    }
    if (!files.has('manifest.json')) throw new Error('ZIP 根目录缺少 manifest.json');
    let json;
    try { json = JSON.parse(readText('manifest.json')); }
    catch (error) { throw new Error(`manifest.json 读取失败：${error}`); }
    const manifest = validatePluginManifest(json);
    const entry = manifest.entry.replace(/^\.\//, '');
    if (!files.has(entry)) throw new Error(`缺少入口文件 '${entry}'`);
    if (manifest.logo?.type === 'image' && !files.has(manifest.logo.src.replace(/^\.\//, ''))) {
        throw new Error(`缺少 logo 图片 '${manifest.logo.src}'`);
    }
    try { checkLifecycle(entry, files, readText); }
    catch (error) { throw new Error(`入口 '${entry}' 无效：${error}`); }
    return manifest;
}
