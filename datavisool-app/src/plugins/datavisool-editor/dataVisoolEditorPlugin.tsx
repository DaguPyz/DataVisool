/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, type ComponentType} from 'react';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import {Loading} from '@datavisool/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShellKey, type EditorProjectContribution} from '@datavisool/sdk/plugin/contracts/editorShell';
import {editProjectLoaderKey} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';

interface ProjectRegistration {
    readonly service: EditorProjectContribution;
    Editor?: ComponentType<{id: string}>;
}

/** 注册主编辑器路由并打开项目会话。 */
export function createDataVisoolEditorPlugin(): Plugin {
    return {
        id: 'datavisool-editor',
        version: '0.1.0',
        requires: [editProjectLoaderKey, editorLayoutKey, layoutKey, routerKey],
        provides: [editorShellKey],
        activate(context) {
            const editProjectLoader = context.get(editProjectLoaderKey);
            const editorLayout = context.get(editorLayoutKey);
            const layout = context.get(layoutKey);
            const router = context.get(routerKey);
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
            context.provide(editorShellKey, {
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
