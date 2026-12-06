/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense, useSyncExternalStore, type ReactNode} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {Loading} from '@datavisool/ui';
import {uiKey, type UiOverlay, type UiProvider} from '@datavisool/sdk/plugin/contracts/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import {localizedUiProviderKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {errorUiKey} from '@datavisool/sdk/plugin/contracts/errorUi';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';

interface UiPluginOptions {
    readonly homePath: string;
}

export function createUiPlugin({homePath}: UiPluginOptions): Plugin {
    return {
        id: 'ui',
        name: '全局界面',
        description: '装配应用界面的公共容器和全局视图。',
        logo: {type: 'icon', name: 'IconBrowser'},
        category: 'system',
        version: '0.1.0',
        requires: [errorUiKey, localizedUiProviderKey, routerKey],
        provides: [uiKey],
        activate(context) {
            const {ErrorBoundary} = context.get(errorUiKey);
            const router = context.get(routerKey);
            const LocalizedUiProvider = context.get(localizedUiProviderKey);
            const listeners = new Set<() => void>();
            let overlays: readonly UiOverlay[] = [];
            let providers: readonly UiProvider[] = [];
            let active = true;
            let mountAttempted = false;
            let root: Root | undefined;

            context.onStop({
                prepare(scope) {
                    if (scope === 'plugin' && root) throw new Error('The mounted UI stops with the application.');
                },
                withdraw() {
                    root?.unmount();
                    root = undefined;
                },
            });
            context.onDispose(() => {
                active = false;
                overlays = [];
                providers = [];
                listeners.clear();
            });

            const subscribe = (listener: () => void) => {
                listeners.add(listener);
                return () => { listeners.delete(listener); };
            };
            const getOverlays = () => overlays;
            function Overlays() {
                return useSyncExternalStore(subscribe, getOverlays).map(({id, View}) => (
                    <Suspense key={id} fallback={null}><View/></Suspense>
                ));
            }
            const getProviders = () => providers;
            function Providers({children}: {children: ReactNode}) {
                return useSyncExternalStore(subscribe, getProviders).reduceRight(
                    (content, {id, Provider}) => <Provider key={id}>{content}</Provider>,
                    children,
                );
            }

            context.provide(uiKey, {
                registerProvider({id, Provider}) {
                    if (!active || mountAttempted) throw new Error('Register providers before mounting the UI.');
                    if (!id.trim() || providers.some(provider => provider.id === id)) {
                        throw new Error(`Invalid or duplicate UI provider ID '${id}'.`);
                    }
                    const provider = {id, Provider};
                    providers = [...providers, provider];
                    return {
                        dispose() {
                            if (!providers.includes(provider)) return;
                            providers = providers.filter(item => item !== provider);
                            for (const listener of listeners) listener();
                        },
                    };
                },
                registerOverlay({id, View}) {
                    if (!active || mountAttempted) throw new Error('Register overlays before mounting the UI.');
                    if (!id.trim() || overlays.some(overlay => overlay.id === id)) {
                        throw new Error(`Invalid or duplicate UI overlay ID '${id}'.`);
                    }
                    const overlay = {id, View};
                    overlays = [...overlays, overlay];
                    return {
                        dispose() {
                            if (!overlays.includes(overlay)) return;
                            overlays = overlays.filter(item => item !== overlay);
                            for (const listener of listeners) listener();
                        },
                    };
                },
                mount(container) {
                    if (!active) throw new Error('UI plugin is not active.');
                    if (mountAttempted) throw new Error('The UI can only be mounted once.');
                    mountAttempted = true;
                    const routerView = router.createView();
                    root = createRoot(container);
                    root.render(
                        <LocalizedUiProvider>
                            <ErrorBoundary homePath={homePath}>
                                <Providers>
                                    <Suspense fallback={<Loading/>}>
                                        {routerView}
                                    </Suspense>
                                    <Overlays/>
                                </Providers>
                            </ErrorBoundary>
                        </LocalizedUiProvider>,
                    );
                },
            }, {registerOverlay: 'registration', registerProvider: 'registration'});
        },
    };
}
