/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, type ComponentType} from 'react';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import {Loading} from '@datavisool/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {EditorProjectContribution} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';

/** 注册主编辑器路由并打开项目会话。 */
export function createDataVisoolEditorPlugin(): Plugin {
    return {
        id: 'datavisool-editor',
        version: '0.1.0',
        requires: ['editProjectLoader', 'editorLayout', 'router'],
        provides: ['editorShell'],
        activate(context) {
            const {editProjectLoader, editorLayout, router} = context;
            const projectEditor = observable.box<ComponentType<{id: string}> | undefined>(undefined, {deep: false});
            let active = true;
            let accepting = true;
            context.onStop({
                pause() { accepting = false; },
                cancel() { if (active) accepting = true; },
            });
            context.onDispose(() => {
                active = false;
                accepting = false;
                runInAction(() => projectEditor.set(undefined));
            });
            context.provide('editorShell', {
                registerProject(contribution: EditorProjectContribution) {
                    if (!accepting) throw new Error('The editor is stopping.');
                    if (projectEditor.get()) throw new Error('An editor project is already registered.');
                    const Editor = lazy(async () => {
                        const [{default: Designer}, createSession, projectFeature] = await Promise.all([
                            import('./Designer.tsx'),
                            editProjectLoader.prepare(),
                            contribution.prepare(),
                        ]);
                        if (!active || projectEditor.get() !== Editor) throw new Error('The editor project was withdrawn.');
                        return {
                            default: ({id}: {id: string}) =>
                                <Designer key={id} id={id} layout={editorLayout} createSession={createSession} projectFeature={projectFeature}
                                          returnHome={() => router.navigate('/home')}/>,
                        };
                    });
                    runInAction(() => projectEditor.set(Editor));
                    return () => {
                        if (projectEditor.get() === Editor) runInAction(() => projectEditor.set(undefined));
                    };
                },
            });
            const ProjectRoute = observer(({id}: {id: string}) => {
                const Editor = projectEditor.get();
                return Editor ? <Editor id={id}/> : <Loading/>;
            });
            const routes = router.registerRoutes([{
                id: 'app:designer',
                path: '/designer',
                render: ({location}) => <ProjectRoute id={new URLSearchParams(location.search).get('id') ?? ''}/>,
            }]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
        },
    };
}
