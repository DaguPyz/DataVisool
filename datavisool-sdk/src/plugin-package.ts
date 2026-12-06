/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import validVersion from 'semver/functions/valid.js';
import satisfies from 'semver/functions/satisfies.js';
import validRange from 'semver/ranges/valid.js';
import {version as sdkVersion, exports as sdkExports} from '../package.json';
import {isReservedServiceName} from './plugin/ServiceKey.js';
import {pluginCategories, type Plugin, type PluginCategory, type PluginLogo} from './plugin/Plugin.js';

/** Bare ESM specifiers a plugin build leaves external for the host import map. */
export const pluginHostModules: readonly string[] = [
    'react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client',
    ...Object.keys(sdkExports).filter(key => key !== './plugin-package/archive')
        .map(key => key === '.' ? '@datavisool/sdk' : '@datavisool/sdk/' + key.slice(2)),
];

export interface PluginManifest {
    readonly protocolVersion: 1;
    readonly id: string;
    readonly name: string;
    readonly description?: string;
    /** Image paths are relative to the package root. */
    readonly logo?: PluginLogo;
    readonly category: PluginCategory;
    readonly version: string;
    readonly sdk: string;
    readonly entry: string;
    readonly requires: string[];
    readonly runtimeRequires: string[];
    readonly provides: string[];
}

/** Canonical archive member name, with no URL escapes or directory traversal. */
export function validatePackagePath(path: string): void {
    if (/[\\:%?#\u0000-\u001f\u007f]/.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')) {
        throw new Error(`无效的插件包路径 '${path}'`);
    }
}

export const pluginImageMediaTypes = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
} as const;

function validatePluginLogo(input: unknown): PluginLogo | undefined {
    if (input === undefined) return undefined;
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('logo 必须是对象');
    const {type, name, src} = input as Record<string, unknown>;
    if (type === 'icon') {
        if (typeof name !== 'string' || !/^Icon[A-Za-z][A-Za-z0-9]*$/.test(name)) throw new Error('logo.name 必须是有效的图标名称');
        return {type, name: name as `Icon${string}`};
    }
    if (type !== 'image') throw new Error('logo.type 必须为 icon 或 image');
    const extension = typeof src === 'string' && src.match(/\.[a-z0-9]+$/i)?.[0].toLowerCase();
    if (typeof src !== 'string' || !extension || !(extension in pluginImageMediaTypes)) {
        throw new Error('logo.src 必须指向受支持的包内图片文件');
    }
    validatePackagePath(src.replace(/^\.\//, ''));
    return {type, src};
}

function declaration(input: unknown, field: string): string[] {
    if (!Array.isArray(input)) throw new Error(`${field} 必须是能力 ID 数组`);
    const names = new Set<string>();
    for (const name of input) {
        if (typeof name !== 'string' || !name || name.trim() !== name || names.has(name) || isReservedServiceName(name)) {
            throw new Error(`${field} 包含无效、重复或保留的能力 ID '${name}'`);
        }
        names.add(name);
    }
    return Array.from(names);
}

export function validatePluginManifest(input: unknown): PluginManifest {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('manifest.json 必须是对象');
    const {protocolVersion, id, name, description, logo: inputLogo, category, version, sdk, entry, ...abilities} = input as Record<string, unknown>;
    if (protocolVersion !== 1) throw new Error('protocolVersion 必须为 1');
    if (typeof id !== 'string' || id.length > 128 || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id.endsWith('.')) {
        throw new Error('id 必须是可用作目录名的插件标识');
    }
    if (typeof name !== 'string' || !name.trim()) throw new Error('name 必须是非空名称');
    if (description !== undefined && typeof description !== 'string') throw new Error('description 必须是字符串');
    const logo = validatePluginLogo(inputLogo);
    if (!pluginCategories.includes(category as PluginCategory)) throw new Error(`未知的插件 category '${category}'`);
    if (typeof version !== 'string' || version.length > 64 || !/^\d/.test(version) || version !== version.trim() || !validVersion(version)) {
        throw new Error('version 必须是有效的 SemVer 版本');
    }
    if (typeof sdk !== 'string' || !sdk.trim() || !validRange(sdk)) throw new Error('sdk 必须是有效的 SemVer 版本范围');
    if (!satisfies(sdkVersion, sdk)) throw new Error(`sdk 版本不兼容：宿主 ${sdkVersion}，要求 ${sdk}`);
    if (typeof entry !== 'string' || !/\.m?js$/.test(entry)) throw new Error('entry 必须指向包内的 ESM .js 或 .mjs 文件');
    validatePackagePath(entry.replace(/^\.\//, ''));
    const requires = declaration(abilities.requires, 'requires');
    const runtimeRequires = declaration(abilities.runtimeRequires, 'runtimeRequires');
    const provides = declaration(abilities.provides, 'provides');
    if (runtimeRequires.some(key => requires.includes(key))) throw new Error('requires 与 runtimeRequires 声明了相同能力');
    return {protocolVersion, id, name, ...(description === undefined ? {} : {description}), ...(logo ? {logo} : {}),
        category: category as PluginCategory, version, sdk, entry, requires, runtimeRequires, provides};
}

/** Resolve a non-executable display asset even when the plugin entry is disabled. */
export function resolvePluginLogo(manifest: Pick<PluginManifest, 'entry' | 'logo'>, entryUrl: string): PluginLogo | undefined {
    try {
        const logo = validatePluginLogo(manifest.logo);
        if (logo?.type !== 'image') return logo;
        const entry = manifest.entry.replace(/^\.\//, '');
        validatePackagePath(entry);
        const url = new URL(entryUrl, document.baseURI);
        if (!['http:', 'https:'].includes(url.protocol) || !decodeURIComponent(url.pathname).endsWith('/' + entry)) return undefined;
        const packageRoot = new URL('../'.repeat(entry.split('/').length - 1) || './', url);
        const asset = logo.src.replace(/^\.\//, '').split('/').map(encodeURIComponent).join('/');
        return {type: 'image', src: new URL(asset, packageRoot).href};
    } catch {
        return undefined;
    }
}

function isLifecycleFunction(value: unknown): boolean {
    return typeof value === 'function' && !/^class(?:\s|\{|\/)/.test(Function.prototype.toString.call(value));
}

/** Load a validated package without activating it. The caller owns registration with Visloom. */
export async function loadPluginEntry(input: unknown, entryUrl: string): Promise<Plugin> {
    const manifest = validatePluginManifest(input);
    const url = new URL(entryUrl, document.baseURI).href;
    const module = await import(/* @vite-ignore */ url).catch(error => {
        throw new Error(`插件 '${manifest.id}' 入口加载失败（${url}）：${error}`);
    });
    if (!isLifecycleFunction(module.activate)) throw new Error('入口必须具名导出 activate 函数');
    if ('deactivate' in module && !isLifecycleFunction(module.deactivate)) throw new Error('入口的 deactivate 必须是函数');
    return {...manifest, ...(manifest.logo ? {logo: resolvePluginLogo(manifest, url)} : {}),
        activate: module.activate, deactivate: module.deactivate};
}
