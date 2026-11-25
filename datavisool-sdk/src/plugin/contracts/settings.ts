/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';

export interface SettingsSection {
    readonly id: string;
    /** Lower values appear first. Sections with equal order are sorted by ID. */
    readonly order: number;
    /** Source labels translated by the settings page. */
    readonly title: string;
    readonly subtitle?: string;
    readonly icon?: ReactNode;
    readonly View: ComponentType;
}

export interface SettingsService {
    /** Register a section and return an idempotent function to withdraw it. */
    registerSection(section: SettingsSection): () => void;
}

declare module '../../plugin.js' {
    interface PluginServices {
        settings: SettingsService;
    }
}
