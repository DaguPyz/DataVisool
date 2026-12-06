/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {screenFitKey} from '@datavisool/sdk/plugin/contracts/screenFit';

/**
 * 提供预览与发布页面使用的画布适配组件，支持等比缩放、拉伸和单轴铺满。
 * 组件按需加载，卸载时清理尺寸监听、延迟任务并恢复页面滚动状态。
 * @pluginDocs
 */
export function createScreenFitPlugin(): Plugin {
    return {
        id: 'screen-fit',
        name: '画布适配',
        description: '在项目展示时按容器大小缩放画布。',
        logo: {type: 'icon', name: 'IconMaximize'},
        category: 'service',
        version: '0.1.0',
        requires: [],
        provides: [screenFitKey],
        activate(context) {
            const ScreenFit = lazy(() => import('./ScreenFit.tsx'));
            context.provide(screenFitKey, {ScreenFit});
        },
    };
}
