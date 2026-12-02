/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconImage} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorLayoutKey, type EditorOverlayProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

const overlayId = 'project.cover';

export function createEditorProjectCoverPlugin(): Plugin {
    return {
        id: 'editor-project-cover',
        version: '0.1.0',
        requires: [editorLayoutKey, backendRequestKey, globalMessageKey, editorProjectActionsKey],
        provides: [],
        activate(context) {
            const editorLayout = context.get(editorLayoutKey);
            const backendRequest = context.get(backendRequestKey);
            const globalMessage = context.get(globalMessageKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const uploads = new Set<Promise<void>>();
            let accepting = true;
            const canEdit = () => accepting;
            const trackUpload = (task: Promise<void>) => {
                uploads.add(task);
                const forget = () => { uploads.delete(task); };
                void task.then(forget, forget);
            };

            context.onStop({
                pause() { accepting = false; },
                async prepare() { await Promise.allSettled(uploads); },
                cancel() { accepting = true; },
            });
            context.onDispose(() => { accepting = false; });

            const View = lazy(async () => {
                const {CoverConfig} = await import('./CoverConfig.tsx');
                return {
                    default: ({onClose, project}: EditorOverlayProps) => {
                        const projectId = project.editing?.read()?.rootId;
                        if (!projectId) return null;
                        return createElement(CoverConfig, {
                            onClose, canEdit, globalMessage, trackUpload,
                            uploadCover(file: File) {
                                const form = new FormData();
                                form.append('file', file);
                                form.append('id', projectId);
                                return backendRequest.upload<string>('/api/project/cover', form);
                            },
                        });
                    },
                };
            });
            context.onDispose(editorLayout.registerOverlay({id: overlayId, View}));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'project-cover',
                label: '设置封面快照',
                order: 30,
                icon: createElement(IconImage, {size: 17}),
                onSelect() { if (canEdit()) editorLayout.openOverlay(overlayId); },
            }));
        },
    };
}
