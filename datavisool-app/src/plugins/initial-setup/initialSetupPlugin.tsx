/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Root} from 'react-dom/client';
import type {Plugin} from '@datavisool/sdk/plugin';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {describeSetupError, readSetupStatus, type SetupStatus} from './setupStatus.ts';

interface InitialSetupPluginOptions {
    readonly container: HTMLElement;
    readonly onReady: () => void;
    readonly onStartupFailure: (message: string, cause: unknown) => void;
}

/** 提供新部署的首次设置引导。 */
export function createInitialSetupPlugin({container, onReady, onStartupFailure}: InitialSetupPluginOptions): Plugin {
    return {
        id: 'initial-setup',
        name: '首次设置',
        description: '在浏览器中初始化新的 DataVisool 部署。',
        category: 'system',
        version: '0.1.0',
        requires: [i18nKey],
        provides: [],
        async activate(context) {
            const i18n = context.get(i18nKey);
            const requests = new AbortController();
            let root: Root | undefined;
            context.onDispose(() => {
                requests.abort();
                root?.unmount();
            });

            let status: SetupStatus;
            try {
                status = await readSetupStatus(requests.signal);
            } catch (error) {
                onStartupFailure(describeSetupError(error, i18n.getLocale()), error);
                return;
            }
            if (status.status === 'ready') {
                onReady();
                return;
            }

            const [{createRoot}, {InitialSetup}] = await Promise.all([
                import('react-dom/client'),
                import('./InitialSetup.tsx'),
            ]);
            root = createRoot(container);
            root.render(<InitialSetup i18n={i18n} status={status} signal={requests.signal}/>);
        },
    };
}
