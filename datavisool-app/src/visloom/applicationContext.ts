/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ServiceType} from '@datavisool/sdk/plugin';

export interface VisloomContext {
    get<Name extends string>(pluginId: string, service: Name): ServiceType<Name>;
}

let context: VisloomContext | undefined;

export function initContext(value: VisloomContext): void {
    if (context) throw new Error('The Visloom application context is already initialized.');
    context = value;
}

export function getContext(): VisloomContext {
    if (!context) throw new Error('The Visloom application context is not initialized.');
    return context;
}

export function clearContext(value: VisloomContext): void {
    if (context === value) context = undefined;
}
