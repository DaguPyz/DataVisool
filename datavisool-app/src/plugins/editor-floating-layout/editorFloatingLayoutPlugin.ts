/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey, editorLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {getFloatingCanvasInsets} from './getFloatingCanvasInsets.ts';

const layoutId = 'editor.floating';

/**
 * 登记主编辑器的内置悬浮布局，在画布四周放置工具栏、面板和缩放控件。
 * @pluginDocs
 */
export function createEditorFloatingLayoutPlugin(): Plugin {
    return {
        id: 'editor-floating-layout',
        name: '编辑器悬浮布局',
        description: '为编辑器提供围绕画布布置的悬浮面板布局。',
        logo: {type: 'icon', name: 'IconCards'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const fallback = context.get(editorLayoutKey).registerFallback({
                layoutId,
                pluginId: 'editor-floating-layout',
                interfaceVersion: editorLayoutInterfaceVersion,
                priority: 0,
                create: () => ({
                    api: {
                        layoutId,
                        View: lazy(() => import('./FloatingEditorLayout.tsx')),
                        getCanvasInsets: getFloatingCanvasInsets,
                    },
                }),
            });
            context.onDispose(fallback.dispose);
            context.onStop({
                prepare(scope) {
                    if (scope === 'plugin') throw new Error('The built-in editor layout stops with the application.');
                },
            });
        },
    };
}
