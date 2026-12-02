/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface GlobalMessageOptions {
    readonly key?: string;
    readonly type?: 'open' | 'loading' | 'success' | 'info' | 'warning' | 'error';
    readonly content?: ReactNode;
    readonly message?: ReactNode;
    readonly description?: ReactNode;
    /** Time in milliseconds. Use 0 to keep the message open. */
    readonly duration?: number;
    readonly closable?: boolean;
    readonly icon?: ReactNode;
    readonly action?: ReactNode;
    readonly onClose?: () => void;
}

export interface GlobalMessageService {
    open(options: GlobalMessageOptions): string;
    success(content: ReactNode, duration?: number): Promise<void>;
    info(content: ReactNode, duration?: number): Promise<void>;
    warning(content: ReactNode, duration?: number): Promise<void>;
    error(content: ReactNode, duration?: number): Promise<void>;
    /** Close the message with this key or the ID returned by open. */
    destroy(id: string): void;
}

export const globalMessageKey = createServiceKey<GlobalMessageService>('globalMessage');

declare module '../../plugin.js' {
    interface PluginServices {
        globalMessage: ServiceType<typeof globalMessageKey>;
    }
}
