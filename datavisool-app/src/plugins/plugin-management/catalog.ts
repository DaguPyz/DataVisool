/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {AppPluginLoaderService, InstalledAppPlugin, PluginDeclaration} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {resolvePluginLogo} from '@datavisool/sdk/plugin-package';

export const categoryNames = {system: '系统基础', editor: '编辑器功能', workbench: '工作台功能',
    component: '画布组件', service: '应用服务', unknown: '未分类'};
export const sourceNames = {builtin: '内置', installed: '脚手架安装'};
export const stateNames = {active: '已激活', waiting: '等待依赖', entryError: '入口加载失败', failed: '激活失败',
    inactive: '未激活', activating: '正在激活', stopping: '正在停用'};

function errorText(error: unknown, seen = new Set<Error>()): string {
    if (!(error instanceof Error) || seen.has(error)) return String(error);
    seen.add(error);
    const causes = error instanceof AggregateError ? [...error.errors] : [];
    if (error.cause !== undefined) causes.push(error.cause);
    return [error.stack || error.message, ...causes.map(cause => errorText(cause, seen))].join('\n');
}

export function catalog(loader: AppPluginLoaderService, records: readonly InstalledAppPlugin[]) {
    function row(declaration: PluginDeclaration, record?: InstalledAppPlugin) {
        const id = record?.pluginId ?? declaration.id;
        const source = record ? 'installed' : 'builtin';
        const runtime = loader.getRuntimeStatus(id, source);
        const entryError = record && loader.getEntryError(id);
        const registrationError = record && loader.getRegistrationError(id);
        const state = entryError ? 'entryError' : registrationError ? 'failed' : runtime?.state ?? 'inactive';
        const failure = entryError || registrationError || (runtime?.state === 'failed' && runtime.error);
        const reason = failure ? (failure instanceof Error ? failure.message : String(failure))
            : runtime?.state === 'waiting' ? runtime.missingRequires.join(', ') : '';
        const description = typeof declaration.description === 'string' ? declaration.description.trim() : '';
        const logo = record ? resolvePluginLogo(record.manifest, record.entryUrl) : declaration.logo;
        return {id, source, key: source + '/' + id, name: declaration.name || id, description, logo,
            category: declaration.category ?? 'unknown', version: record?.pluginVersion ?? declaration.version,
            declaration, record, runtime, state, reason, error: failure ? errorText(failure) : ''} as const;
    }
    return [...records.map(record => row(record.manifest, record)), ...loader.getStartupPlugins().map(plugin => row(plugin))];
}
export type CatalogRow = ReturnType<typeof catalog>[number];
