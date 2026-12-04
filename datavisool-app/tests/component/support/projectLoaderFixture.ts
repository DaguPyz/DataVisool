/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {PluginContext} from '@datavisool/sdk/plugin';
import {withServiceLookup} from './pluginContextFixture.ts';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {BlueprintRuntimeService} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {DesignerRuntimeMode} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {ProjectLoadBinding, ProjectLoadingService} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {createProjectLoadingPlugin} from '@/plugins/project-loading/projectLoadingPlugin.ts';
import {DesignerMode} from '@datavisool/sdk/types';
import {createEditProjectLoaderPlugin} from '@/plugins/edit-project-loader/editProjectLoaderPlugin.ts';
import {createPreviewProjectLoaderPlugin} from '@/plugins/preview-project-loader/previewProjectLoaderPlugin.ts';
import {createReleaseProjectLoaderPlugin} from '@/plugins/release-project-loader/releaseProjectLoaderPlugin.ts';

/** Get the same framework-bound loader a real rendering host would receive. */
export async function projectLoaderStrategy(
    mode: DesignerRuntimeMode, backendRequest: BackendRequestService,
    blueprintRuntime: Pick<BlueprintRuntimeService, 'prepareNodes'> = {prepareNodes: async () => ({}) as never},
) {
    const plugins = {
        [DesignerMode.EDIT]: createEditProjectLoaderPlugin,
        [DesignerMode.PREVIEW]: createPreviewProjectLoaderPlugin,
        [DesignerMode.RELEASE]: createReleaseProjectLoaderPlugin,
    };
    let captured: ProjectLoadBinding | undefined;
    let projectLoading: ProjectLoadingService | undefined;
    async function prepare(binding: ProjectLoadBinding) {
        captured = binding;
        return () => { throw new Error('Unexpected session creation'); };
    }
    await createProjectLoadingPlugin().activate(withServiceLookup({
        backendRequest,
        blueprintRuntime,
        designerProjectHost: {prepare},
        provide(_name: string, service: ProjectLoadingService) { projectLoading = service; },
        onStop() {}, onDispose() {},
    }) as unknown as PluginContext);
    if (!projectLoading) throw new Error('Missing project loading framework');
    await plugins[mode]().activate(withServiceLookup({
        backendRequest, projectLoading, designerSession: {prepareProject: prepare}, onDispose() {}, provide() {},
    }) as unknown as PluginContext);
    await projectLoading.prepare(mode);
    if (!captured) throw new Error('Missing project loading strategy');
    return captured;
}
