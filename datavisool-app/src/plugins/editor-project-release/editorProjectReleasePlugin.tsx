/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {Send} from '@icon-park/react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {EditorProjectHeaderActionProps} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import './ReleaseButton.less';

const overlayId = 'project.release';

export function createEditorProjectReleasePlugin(): Plugin {
    return {
        id: 'editor-project-release',
        version: '0.1.0',
        requires: ['editorProject', 'editorProjectActions', 'editorShell', 'backendRequest', 'globalMessage'],
        provides: [],
        activate(context) {
            const {editorProject, editorProjectActions, editorShell, backendRequest, globalMessage} = context;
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
            context.onDispose(editorShell.registerOverlay({
                id: overlayId,
                group: 'workspace',
                View: ({onClose}) => <ReleaseDialog onClose={onClose} canEdit={canPublish} globalMessage={globalMessage}/>,
            }));

            const ReleaseButton = ({canEdit}: EditorProjectHeaderActionProps) => {
                const uiTranslate = useDataVisoolUITranslate();
                return <button type="button" className="workspace-publish-button"
                               aria-label={uiTranslate('发布项目')} title={uiTranslate('发布')}
                               onClick={() => { if (canPublish() && canEdit()) editorShell.openOverlay(overlayId); }}>
                    <Send theme="outline" size={17}/><span>{uiTranslate('发布')}</span>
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
