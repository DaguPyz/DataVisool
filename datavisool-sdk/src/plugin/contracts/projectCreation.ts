/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType} from 'react';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface ProjectCreationService {
    /** Open the creation form. Resolve to the project ID on success or null when dismissed or unavailable. */
    open(signal?: AbortSignal): Promise<string | null>;
}

export interface NewProjectFormData {
    readonly name: string;
    readonly des?: string;
    readonly width: number;
    readonly height: number;
}

export interface NewProjectDialogProps {
    readonly visible?: boolean;
    readonly onOk?: (data: NewProjectFormData) => void | Promise<void>;
    readonly onCancel?: () => void;
}

export const projectCreationKey = createServiceKey<ProjectCreationService>('projectCreation');

/** Render the creation form with a caller-supplied submit handler. */
export const newProjectDialogKey = createServiceKey<ComponentType<NewProjectDialogProps>>('newProjectDialog');

declare module '../../plugin.js' {
    interface PluginServices {
        projectCreation: ServiceType<typeof projectCreationKey>;
        newProjectDialog: ServiceType<typeof newProjectDialogKey>;
    }
}
