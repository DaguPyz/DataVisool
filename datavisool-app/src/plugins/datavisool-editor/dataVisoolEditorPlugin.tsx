/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, type ComponentType} from 'react';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import {Loading} from '@datavisool/ui';
import {IconDashboard} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShellKey, type EditorProjectContribution, type EditorProjectViewContribution} from '@datavisool/sdk/plugin/contracts/editorShell';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';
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
        name: 'DataVisool编辑器',
        description: '装配编辑器页面，组织项目、画布和蓝图等编辑视图。',
        logo: {type: 'icon', name: 'IconEditDocument'},
        category: 'editor',
        version: '0.1.0',
        requires: [editProjectLoaderKey, editorLayoutKey, layoutKey, routerKey],
        runtimeRequires: [editorToolbarKey],
        provides: [editorShellKey],
        activate(context) {
            const editProjectLoader = context.get(editProjectLoaderKey);
            const editorLayout = context.get(editorLayoutKey);
            const layout = context.get(layoutKey);
            const router = context.get(routerKey);
            const returnHome = () => router.navigate('/home');
            const registeredProject = observable.box<ProjectRegistration | undefined>(undefined, {deep: false});
            const projectViews = observable.map<string, EditorProjectViewContribution>(undefined, {deep: false});
            const readProjectViews = () => [...projectViews.values()];
            let active = true;
            let accepting = true;
            context.onStop({
                pause() { accepting = false; },
                cancel() { if (active) accepting = true; },
            });
            context.onDispose(() => {
                active = false;
                accepting = false;
                runInAction(() => {
                    registeredProject.set(undefined);
                    projectViews.clear();
                });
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
                registerProjectView(view) {
                    if (!accepting) throw new Error('The editor is stopping.');
                    if (projectViews.has(view.id)) throw new Error(`Editor project view '${view.id}' is already registered.`);
                    const registration = {...view};
                    runInAction(() => projectViews.set(view.id, registration));
                    return () => {
                        if (projectViews.get(view.id) === registration) runInAction(() => projectViews.delete(view.id));
                    };
                },
            }, {registerProject: 'cleanup', registerProjectView: 'cleanup'});
            context.onRuntimeService(editorToolbarKey, toolbar => toolbar.registerButton({
                id: 'editor-return-home',
                group: 'navigation',
                order: 0,
                position: 'leading',
                label: '返回首页',
                icon: <IconDashboard size={19}/>,
                isDisabled: ({project}) => !project?.hasOperation('save'),
                onClick({project}) {
                    if (!accepting || !project) return;
                    void project.save().then(saved => {
                        if (saved && accepting) return returnHome();
                    }).catch(error => console.error('返回首页失败', error));
                },
            }));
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
                                      returnHome={returnHome} readProjectViews={readProjectViews}/>,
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
