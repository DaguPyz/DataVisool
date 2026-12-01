/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerWorkspaceCanvas, DesignerWorkspaceRuntime} from '@datavisool/sdk/plugin/contracts/designerSession';
import {createBlueprintRuntime} from '@/plugins/blueprint-runtime/internal/createBlueprintRuntime.ts';
import DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext.ts';
import type DesignerManager from '@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts';
import SceneNavigation from '@/plugins/designer-session/sceneNavigation.ts';
import {createEditingWorkspace} from '@/plugins/designer-session/editingWorkspace.ts';
import {createDataSourceFixture} from './dataSourceFixture.ts';

export function createSceneNavigationFixture() {
    let version = 0;
    return new SceneNavigation<DesignerManager>(() => ++version);
}

export function createRuntimeWithNavigation(
    blueprint = createBlueprintRuntime().runtime,
    ...services: Tail<ConstructorParameters<typeof DesignerRuntimeContext>>
) {
    if (!services[3]) services[3] = createDataSourceFixture();
    return Object.assign(new DesignerRuntimeContext(blueprint, ...services), {managerStore: createSceneNavigationFixture()});
}

type Tail<T extends unknown[]> = T extends [unknown, ...infer Rest] ? Rest : never;

export const fixtureWorkspaceEvents = {
    workspaceChanged() {},
    blueprintChanged() {},
    layerChanged() {},
};

export function fixtureEditingWorkspace<Canvas extends DesignerWorkspaceCanvas>(host: DesignerWorkspaceRuntime<Canvas>) {
    return createEditingWorkspace(host, undefined, async () => undefined, fixtureWorkspaceEvents, () => true);
}
