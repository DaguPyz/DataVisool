/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';

export interface NotFoundPageService {
    /** Show the not-found page at the current URL. */
    render(): ReactNode;
}

declare module '../../plugin.js' {
    interface PluginServices {
        notFoundPage: NotFoundPageService;
    }
}
