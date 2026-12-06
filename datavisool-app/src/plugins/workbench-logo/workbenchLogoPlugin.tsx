/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useSyncExternalStore} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {brandLogoChangedKey} from '@datavisool/sdk/plugin/contracts/brand';
import {registerWorkbenchRegion, type WorkbenchRegionProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {LogoRevisions} from './WorkbenchLogo.tsx';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';

/**
 * 向选中的工作台布局登记 Logo，响应品牌图片更新，并在加载失败时显示默认图片。
 * @pluginDocs
 */
export function createWorkbenchLogoPlugin(): Plugin {
    const Logo = lazy(() => import('./WorkbenchLogo.tsx'));

    return {
        id: 'workbench-logo',
        name: '工作台标志',
        description: '在工作台侧栏显示当前品牌标志。',
        logo: {type: 'icon', name: 'IconTag'},
        category: 'workbench',
        version: '0.1.0',
        requires: [layoutKey],
        provides: [],
        activate(context) {
            const listeners = new Set<() => void>();
            let logoRevisions: LogoRevisions = {};

            const getLogoRevisions = () => logoRevisions;
            const subscribe = (listener: () => void) => {
                listeners.add(listener);
                return () => { listeners.delete(listener); };
            };

            function LogoRegion({compact}: WorkbenchRegionProps['logo']) {
                const revisions = useSyncExternalStore(subscribe, getLogoRevisions);
                return <Logo compact={compact} logoRevisions={revisions}/>;
            }

            context.onDispose(context.on(brandLogoChangedKey, logo => {
                const revision = Math.max(Date.now(), (logoRevisions[logo] ?? 0) + 1);
                logoRevisions = {...logoRevisions, [logo]: revision};
                for (const listener of listeners) listener();
            }));
            registerWorkbenchRegion(context, 'logo', {id: 'workbench-logo', View: LogoRegion});
            context.onDispose(() => listeners.clear());
        },
    };
}
