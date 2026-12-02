/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';
import type {AdaptationType} from '../../types.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface ScreenFitProps {
    children?: ReactNode;
    width: number | string;
    height: number | string;
    bodyOverflowHidden?: boolean;
    delay?: number;
    mode?: AdaptationType;
    scaleChange?: (xScale: number, yScale: number) => void;
}

export interface ScreenFitService {
    /** 按视口适配画布；组件按需加载，使用方需提供 Suspense 边界。 */
    readonly ScreenFit: ComponentType<ScreenFitProps>;
}

export const screenFitKey = createServiceKey<ScreenFitService>('screenFit');

declare module '../../plugin.js' {
    interface PluginServices {
        screenFit: ServiceType<typeof screenFitKey>;
    }
}
