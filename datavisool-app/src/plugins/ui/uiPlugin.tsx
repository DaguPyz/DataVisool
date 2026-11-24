/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense, useSyncExternalStore, type ComponentType} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {GlobalMessage, GlobalModal, Loading, globalMessage, globalModal} from '@datavisool/ui';
import type {RootProvidersProps, UiOverlay} from '@datavisool/sdk/plugin/contracts/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import {createI18nBinding, type I18nBinding} from '@/i18n/i18nBinding.ts';

interface UiPluginOptions {
    readonly RootProviders: ComponentType<RootProvidersProps & I18nBinding>;
    readonly homePath: string;
}

export function createUiPlugin({RootProviders, homePath}: UiPluginOptions): Plugin {
    return {
        id: 'ui',
        version: '0.1.0',
        requires: ['errorUi', 'i18n', 'router'],
        provides: ['ui'],
        activate(context) {
            const {ErrorBoundary} = context.errorUi;
            const router = context.router;
            const i18n = createI18nBinding(context);
            const listeners = new Set<() => void>();
            let overlays: readonly UiOverlay[] = [];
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
                if (mountAttempted) globalModal.destroy();
            });
            context.onDispose(() => {
                if (mountAttempted) globalMessage.destroy();
            });
            context.onDispose(() => {
                active = false;
                overlays = [];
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

            context.provide('ui', {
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
                        <RootProviders {...i18n} renderContent={() => (
                            <ErrorBoundary homePath={homePath}>
                                <Suspense fallback={<Loading/>}>
                                    {routerView}
                                </Suspense>
                                <GlobalMessage/>
                                <GlobalModal/>
                                <Overlays/>
                            </ErrorBoundary>
                        )}/>,
                    );
                },
            });
        },
    };
}
