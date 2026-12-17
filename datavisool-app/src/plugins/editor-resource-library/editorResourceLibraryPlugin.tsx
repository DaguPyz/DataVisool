/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey, type EditorDockPanelProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {designerCatalogKey} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import {IconBox} from '@datavisool/icons';
import {createResourceLibraryLifecycle} from './ResourceLibraryLifecycle.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createEditorResourceLibraryPlugin(): Plugin {
    return {
        id: 'editor-resource-library',
        name: '资源库',
        description: '在编辑器中浏览项目可用的图片、视频等资源。',
        logo: {type: 'icon', name: 'IconBox'},
        category: 'editor',
        version: '0.1.0',
        requires: [privateAssetAccessKey, backendRequestKey, globalMessageKey, globalModalKey, designerCatalogKey, editorCanvasKey, editorLayoutKey, i18nKey],
        provides: [],
        activate(context) {
            const designerCatalog = context.get(designerCatalogKey);
            const editorCanvas = context.get(editorCanvasKey);
            const editorLayout = context.get(editorLayoutKey);
            const assets = context.get(privateAssetAccessKey);
            const globalModal = context.get(globalModalKey);
            const lifecycle = createResourceLibraryLifecycle();
            context.onStop({
                pause() { lifecycle.pause(); },
                prepare() { return lifecycle.prepare(); },
                cancel() { lifecycle.cancel(); },
            });
            context.onDispose(() => lifecycle.dispose());
            context.onDispose(editorLayout.registerDockPanel({
                id: 'source-list', label: '资源库', icon: <IconBox size={20}/>, order: 20,
                Panel: lazy(async () => {
                    const [{default: SourceList}, catalog] = await Promise.all([
                        import('./SourceList.tsx'),
                        designerCatalog.prepare(),
                    ]);
                    return {default: ({onClose}: EditorDockPanelProps) => <SourceList assets={assets} canvas={editorCanvas} catalog={catalog} lifecycle={lifecycle} globalModal={globalModal} onClose={onClose}/>};
                }),
            }));
        },
    };
}
