/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, type ComponentType} from 'react';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import {Loading} from '@datavisool/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {EditorProjectContribution} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';

interface ProjectRegistration {
    readonly service: EditorProjectContribution;
    Editor?: ComponentType<{id: string}>;
}

/** 注册主编辑器路由并打开项目会话。 */
export function createDataVisoolEditorPlugin(): Plugin {
    return {
        id: 'datavisool-editor',
        version: '0.1.0',
        requires: ['editProjectLoader', 'editorLayout', 'layout', 'router'],
        provides: ['editorShell'],
        activate(context) {
            const {editProjectLoader, editorLayout, layout, router} = context;
            const registeredProject = observable.box<ProjectRegistration | undefined>(undefined, {deep: false});
            let active = true;
            let accepting = true;
            context.onStop({
                pause() { accepting = false; },
                cancel() { if (active) accepting = true; },
            });
            context.onDispose(() => {
                active = false;
                accepting = false;
                runInAction(() => registeredProject.set(undefined));
            });
            context.provide('editorShell', {
                registerProject(service) {
                    if (!accepting) throw new Error('The editor is stopping.');
                    if (registeredProject.get()) throw new Error('An editor project is already registered.');
                    const registration = {service};
                    runInAction(() => registeredProject.set(registration));
                    return () => {
                        if (registeredProject.get() === registration) runInAction(() => registeredProject.set(undefined));
                    };
                },
            });
            const ProjectRoute = observer(({id}: {id: string}) => {
                const registration = registeredProject.get();
                if (!registration) return <Loading/>;
                const Editor = registration.Editor ??= lazy(async () => {
                    const [{default: Designer}, createSession, projectFeature] = await Promise.all([
                        import('./Designer.tsx'),
                        editProjectLoader.prepare(),
                        registration.service.prepare(),
                    ]);
                    if (!active || registeredProject.get() !== registration) throw new Error('The editor project was withdrawn.');
                    return {
                        default: ({id}: {id: string}) =>
                            <Designer key={id} id={id} layout={editorLayout} layouts={layout} createSession={createSession} projectFeature={projectFeature}
                                      returnHome={() => router.navigate('/home')}/>,
                    };
                });
                return <Editor id={id}/>;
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
