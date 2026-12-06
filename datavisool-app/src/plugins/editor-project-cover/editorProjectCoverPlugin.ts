/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconImage} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {createProjectDialog, type ProjectDialogProps} from '@/shared/designer/createProjectDialog.tsx';

const dialogId = 'project.cover';

export function createEditorProjectCoverPlugin(): Plugin {
    return {
        id: 'editor-project-cover',
        name: '项目封面',
        description: '从项目画布生成并更新项目列表所用的封面。',
        logo: {type: 'icon', name: 'IconImage'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorShellKey, backendRequestKey, globalMessageKey, editorProjectActionsKey],
        provides: [],
        activate(context) {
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

            const CoverDialog = lazy(async () => {
                const {CoverConfig} = await import('./CoverConfig.tsx');
                return {
                    default: ({onClose, project}: ProjectDialogProps) => {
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
            const coverDialog = createProjectDialog(CoverDialog, canEdit);
            context.onDispose(context.get(editorShellKey).registerProjectView({id: dialogId, View: coverDialog.View}));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'project-cover',
                label: '设置封面快照',
                order: 30,
                icon: createElement(IconImage, {size: 17}),
                onSelect() { coverDialog.open(); },
            }));
        },
    };
}
