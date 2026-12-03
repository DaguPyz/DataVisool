/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense, useLayoutEffect, type ComponentType} from 'react';
import {observable, runInAction, type IObservableValue} from 'mobx';
import {observer} from 'mobx-react';
import type {DesignerProjectSession} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {EditorProjectViewProps} from '@datavisool/sdk/plugin/contracts/editorShell';

export interface ProjectDialogProps extends EditorProjectViewProps {
    onClose(): void;
}

interface OpenDialog {
    readonly id: number;
    close(): void;
}

/** Creates independent dialog state for one feature and its project sessions. */
export function createProjectDialog(Dialog: ComponentType<ProjectDialogProps>, canOpen: (project: DesignerProjectSession) => boolean) {
    const projectStates = new WeakMap<DesignerProjectSession, IObservableValue<OpenDialog | undefined>>();
    let currentProject: DesignerProjectSession | undefined;
    let nextId = 0;

    const stateFor = (project: DesignerProjectSession) => {
        let state = projectStates.get(project);
        if (!state) {
            state = observable.box<OpenDialog | undefined>(undefined, {deep: false});
            projectStates.set(project, state);
        }
        return state;
    };
    const isOpen = () => !!(currentProject && projectStates.get(currentProject)?.get());
    const close = (project = currentProject) => {
        const state = project && projectStates.get(project);
        if (state?.get()) runInAction(() => state.set(undefined));
    };
    const open = (project = currentProject) => {
        if (!project || !canOpen(project)) return false;
        const state = stateFor(project);
        if (!state.get()) {
            const instance: OpenDialog = {
                id: ++nextId,
                close() {
                    if (state.get() === instance) runInAction(() => state.set(undefined));
                },
            };
            runInAction(() => state.set(instance));
        }
        return true;
    };
    const toggle = () => {
        if (!currentProject || !canOpen(currentProject)) return;
        if (isOpen()) close();
        else open();
    };

    const View = observer(function ProjectDialogView({project}: EditorProjectViewProps) {
        useLayoutEffect(() => {
            currentProject = project;
            return () => {
                if (currentProject === project) currentProject = undefined;
                close(project);
            };
        }, [project]);

        const instance = stateFor(project).get();
        if (!instance) return null;
        return <Suspense fallback={null}>
            <Dialog key={instance.id} project={project} onClose={instance.close}/>
        </Suspense>;
    });

    return {View, open, close, isOpen, toggle};
}
