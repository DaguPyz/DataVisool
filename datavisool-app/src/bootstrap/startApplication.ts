/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import logo from '@/shared/assets/datavisool-logo.webp';
import {setFavicon} from '@/util/LogoUtil.ts';
import {appPluginLoaderKey} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {LayoutPreferences} from '@datavisool/sdk/plugin/contracts/layout';
import type {LocaleCode} from '@datavisool/sdk/plugin/contracts/i18n';
import {createI18nPlugin} from '@/plugins/i18n/i18nPlugin.ts';
import {createAppRuntime, mountAppRuntime} from './createAppRuntime.ts';
import type {Visloom} from '../visloom/index.ts';

let startup: Promise<Visloom> | undefined;
let startupLocale: LocaleCode = 'zh-CN';

class StartupError extends Error {}

interface ApplicationOptions {
    readonly layouts?: LayoutPreferences;
    readonly layoutPlugins?: readonly Plugin[];
}

/** Start the browser application once and mount the view after its plugins are ready. */
export function startApplication({layouts, layoutPlugins = []}: ApplicationOptions = {}): Promise<Visloom> {
    startup ??= Promise.resolve().then(async () => {
        const container = document.getElementById('root');
        if (!container) throw new Error("Application root '#root' was not found.");

        const updateStartupLocale = (locale: LocaleCode) => { startupLocale = locale; };
        const localePlugin = createI18nPlugin({onInitialLocale: updateStartupLocale});
        const {createInitialSetupPlugin} = await import('@/plugins/initial-setup/initialSetupPlugin.tsx');
        let ready = false;
        let startupError: StartupError | undefined;
        const setupRuntime = await createAppRuntime([localePlugin, createInitialSetupPlugin({
            container,
            onReady: () => { ready = true; },
            onStartupFailure: (message, cause) => { startupError = new StartupError(message, {cause}); },
        })]);
        if (!ready && !startupError) return setupRuntime;

        await setupRuntime.stop();
        if (startupError) throw startupError;

        const {createAppPlugins} = await import('./appPlugins.ts');
        setFavicon('/static/logo/logo.png', logo);
        const runtime = await createAppRuntime(host => [
            ...createAppPlugins(host, layouts, updateStartupLocale), ...layoutPlugins,
        ]);
        await mountAppRuntime(runtime, container);
        try {
            await runtime.get(appPluginLoaderKey).restoreEnabled();
        } catch (error) {
            console.error('恢复已启用应用插件失败。', error);
        }
        return runtime;
    });
    return startup;
}

export function showStartupError(error: unknown, locale: LocaleCode = startupLocale): void {
    console.error('DataVisool failed to start.', error);
    const isChinese = locale === 'zh-CN';
    const notice = document.createElement('main');
    notice.className = 'datavisool-result-page';
    notice.lang = isChinese ? 'zh-CN' : 'en-US';
    notice.setAttribute('role', 'alert');

    const title = document.createElement('h1');
    title.textContent = isChinese ? 'DataVisool 启动失败' : 'DataVisool failed to start';
    const description = document.createElement('p');
    description.textContent = error instanceof StartupError ? error.message
        : isChinese ? '请重新加载页面后重试。' : 'Reload the page to try again.';
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = isChinese ? '重新加载' : 'Reload';
    reload.addEventListener('click', () => window.location.reload());
    notice.append(title, description, reload);

    const container = document.getElementById('root');
    if (container) container.replaceChildren(notice);
    else document.body?.append(notice);
}
