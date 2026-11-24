/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';

export interface RootProvidersProps {
    readonly renderContent: () => ReactNode;
}

export interface UiService {
    /** Register a provider that wraps routed views and overlays during plugin activation. */
    registerProvider(provider: UiProvider): {dispose(): void};
    /** Register a view at the application root during plugin activation. */
    registerOverlay(overlay: UiOverlay): {dispose(): void};
    /** Attach the root view after all startup plugins have activated. */
    mount(container: HTMLElement): void;
}

export interface UiProvider {
    readonly id: string;
    readonly Provider: ComponentType<{children: ReactNode}>;
}

export interface UiOverlay {
    readonly id: string;
    readonly View: ComponentType;
}

declare module '../../plugin.js' {
    interface PluginServices {
        ui: UiService;
    }
}
