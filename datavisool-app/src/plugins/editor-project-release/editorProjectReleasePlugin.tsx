/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconSend} from '@datavisool/icons';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {editorProjectKey} from '@datavisool/sdk/plugin/contracts/editorProject';
import {editorProjectActionsKey, type EditorProjectHeaderActionProps} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {createProjectDialog} from '@/shared/designer/createProjectDialog.tsx';
import './ReleaseButton.less';

const dialogId = 'project.release';

export function createEditorProjectReleasePlugin(): Plugin {
    return {
        id: 'editor-project-release',
        name: '项目发布',
        description: '在编辑器中将项目发布为可访问的版本。',
        logo: {type: 'icon', name: 'IconSend'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorProjectKey, editorProjectActionsKey, editorShellKey, backendRequestKey, globalMessageKey],
        provides: [],
        activate(context) {
            const editorProject = context.get(editorProjectKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const backendRequest = context.get(backendRequestKey);
            const globalMessage = context.get(globalMessageKey);
            let accepting = true;
            const canPublish = () => accepting;
            context.onDispose(() => { accepting = false; });

            const registration = editorProject.registerPublish(async (request, signal) => {
                const {publishProject} = await import('./publishProject.ts');
                if (!signal.aborted) return publishProject(request, backendRequest, signal);
            });
            context.onStop(registration);
            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
            });
            context.onDispose(registration.dispose);

            const ReleaseDialog = lazy(() => import('./ReleaseHdConfigImpl.tsx'));
            const releaseDialog = createProjectDialog(
                ({onClose}) => <ReleaseDialog onClose={onClose} canEdit={canPublish} globalMessage={globalMessage}/>,
                canPublish,
            );
            context.onDispose(context.get(editorShellKey).registerProjectView({id: dialogId, View: releaseDialog.View}));

            const ReleaseButton = ({canEdit}: EditorProjectHeaderActionProps) => {
                const uiTranslate = useDataVisoolUITranslate();
                return <button type="button" className="workspace-publish-button"
                               aria-label={uiTranslate('发布项目')} title={uiTranslate('发布')}
                               onClick={() => { if (canEdit()) releaseDialog.open(); }}>
                    <IconSend size={17}/><span>{uiTranslate('发布')}</span>
                </button>;
            };
            context.onDispose(editorProjectActions.registerProjectHeaderAction({
                id: 'project-release',
                order: 10,
                View: ReleaseButton,
            }));
        },
    };
}
