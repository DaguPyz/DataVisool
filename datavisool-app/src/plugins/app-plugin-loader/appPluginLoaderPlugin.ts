/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {LocalizedText} from '@datavisool/ui/basic';
import {IconTerminal} from '@datavisool/icons';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {Plugin} from '@datavisool/sdk/plugin';
import {appPluginLoaderKey, type PluginRegistrationHost} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

import {settingsKey} from '@datavisool/sdk/plugin/contracts/settings';
import {DevelopmentConnection} from './DevelopmentConnection.ts';
import {InstalledPlugins} from './InstalledPlugins.ts';

const DevelopmentSettings = lazy(() => import('./DevelopmentSettings.tsx'));

export function createAppPluginLoaderPlugin(host: PluginRegistrationHost): Plugin {
    return {
        id: 'app-plugin-loader',
        name: '应用插件加载',
        description: '加载已启用的外部插件，并管理安装、更新和停用。',
        logo: {type: 'icon', name: 'IconPlug'},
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
            const installed = new InstalledPlugins(host, backend);
            context.provide(appPluginLoaderKey, installed);
            context.onDispose(() => installed.dispose());
        },
    };
}
