/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginContext} from '@datavisool/sdk/plugin';
import type {WorkbenchPageDefinition} from '@datavisool/sdk/plugin/contracts/workbenchPages';

export const workbenchIconProps = {theme: 'outline', size: 18, fill: 'currentColor'} as const;

export function registerWorkbenchPage(
    context: Pick<PluginContext, 'workbenchPages' | 'onStop' | 'onDispose'>,
    page: WorkbenchPageDefinition,
): void {
    const registration = context.workbenchPages.registerPage(page);
    context.onStop(registration);
    context.onDispose(registration.dispose);
}
