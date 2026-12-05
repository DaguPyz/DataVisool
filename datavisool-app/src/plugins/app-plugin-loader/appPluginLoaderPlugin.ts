/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {LocalizedText} from '@datavisool/ui/basic';
import {IconTerminal} from '@datavisool/icons';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {Plugin, PluginRuntimeStatus} from '@datavisool/sdk/plugin';
import {appPluginLoaderKey, type PluginRegistrationHost} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {loadPluginEntry, type PluginManifest} from '@datavisool/sdk/plugin-package';

import {createElement, lazy} from 'react';
import {settingsKey} from '@datavisool/sdk/plugin/contracts/settings';
import {DevelopmentConnection} from './DevelopmentConnection.ts';

const DevelopmentSettings = lazy(() => import('./DevelopmentSettings.tsx'));

interface PackageEntry {
    readonly manifest: PluginManifest;
    readonly entryUrl: string;
}

const path = '/api/app-plugins';

export function createAppPluginLoaderPlugin(host: PluginRegistrationHost): Plugin {
    return {
        id: 'app-plugin-loader',
        name: '应用插件加载',
        category: 'system',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey],
        runtimeRequires: [settingsKey],
        provides: [appPluginLoaderKey],
        activate(context) {
            const backend = context.get(backendRequestKey);
            const messages = context.get(globalMessageKey);
            const development = new DevelopmentConnection(host, source => {
                void messages.error(createElement(LocalizedText, {source}));
            });
            context.onRuntimeService(settingsKey, settings => settings.registerSection({
                id: 'plugin-development', order: 50, title: '开发模式', icon: createElement(IconTerminal, {size: 20}),
                View: () => createElement(DevelopmentSettings, {connection: development}),
            }));
            context.onStop({prepare(scope) {
                if (scope === 'plugin' && development.getSnapshot().address) throw new Error('请先断开插件开发连接。');
            }});
            context.onDispose(() => development.close());
            const controller = new AbortController();
            const {signal} = controller;
            const entryErrors = new Map<string, Error>();
            const registered = new Map<string, string>();
            const pending = new Map<string, Promise<PluginRuntimeStatus>>();

            async function importAndRegister({manifest, entryUrl}: PackageEntry) {
                let plugin: Plugin;
                try {
                    const url = new URL(entryUrl, document.baseURI);
                    if (typeof entryUrl !== 'string' || !entryUrl.trim() || url.origin !== location.origin
                        || !['http:', 'https:'].includes(url.protocol)) {
                        throw new Error('已安装插件需要同源的 HTTP 入口地址。');
                    }
                    plugin = await loadPluginEntry(manifest, url.href);
                } catch (cause) {
                    const error = cause instanceof Error ? cause : new Error(String(cause));
                    if (!signal.aborted) entryErrors.set(manifest.id, error);
                    throw error;
                }
                signal.throwIfAborted();
                entryErrors.delete(plugin.id);
                const result = await host.registerPlugin(plugin);
                if (!signal.aborted) registered.set(plugin.id, plugin.version);
                return result;
            }

            function load(record: PackageEntry): Promise<PluginRuntimeStatus> {
                signal.throwIfAborted();
                const {id, version} = record.manifest;
                const status = host.getPluginStatus(id);
                if (registered.get(id) === version && status?.version === version
                    && (status.state === 'active' || status.state === 'waiting')) return Promise.resolve(status);
                const key = id + '@' + version;
                let result = pending.get(key);
                if (!result) {
                    result = importAndRegister(record).finally(() => pending.delete(key));
                    pending.set(key, result);
                }
                return result;
            }

            context.provide(appPluginLoaderKey, {
                async restoreEnabled() {
                    const records = await backend.getOrThrow<PackageEntry[]>(path + '/enabled', {
                        auth: 'anonymous', suppressErrorMessage: true, signal,
                    });
                    for (const record of records) {
                        signal.throwIfAborted();
                        try {
                            await load(record);
                        } catch (error) {
                            signal.throwIfAborted();
                            console.error('恢复应用插件失败。', record?.manifest?.id, error);
                        }
                    }
                },
                async install(file) {
                    const data = new FormData();
                    data.append('file', file);
                    const record = await backend.postOrThrow<PackageEntry>(path, data, {signal});
                    return load(record);
                },
                async enable(id) {
                    const base = path + '/' + encodeURIComponent(id);
                    await backend.postOrThrow(base + '/enabled', {enabled: true}, {signal});
                    const record = await backend.getOrThrow<PackageEntry & {enabled: boolean}>(base + '/detail', {signal});
                    if (!record.enabled || record.manifest.id !== id) throw new Error('插件启用记录已变化。');
                    return load(record);
                },
                getEntryError: id => entryErrors.get(id),
            });
            context.onDispose(() => {
                controller.abort();
                entryErrors.clear();
                registered.clear();
            });
        },
    };
}
