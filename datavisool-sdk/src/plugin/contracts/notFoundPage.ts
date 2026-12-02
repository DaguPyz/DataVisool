/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface NotFoundPageService {
    /** Show the not-found page at the current URL. */
    render(): ReactNode;
}

export const notFoundPageKey = createServiceKey<NotFoundPageService>('notFoundPage');

declare module '../../plugin.js' {
    interface PluginServices {
        notFoundPage: ServiceType<typeof notFoundPageKey>;
    }
}
