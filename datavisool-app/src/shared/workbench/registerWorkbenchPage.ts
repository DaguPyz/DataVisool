/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginContext} from '@datavisool/sdk/plugin';
import {workbenchPagesKey, type WorkbenchPageDefinition} from '@datavisool/sdk/plugin/contracts/workbenchPages';

export const workbenchIconProps = {size: 18} as const;

export function registerWorkbenchPage(
    context: Pick<PluginContext, 'get' | 'onStop' | 'onDispose'>,
    page: WorkbenchPageDefinition,
): void {
    const registration = context.get(workbenchPagesKey).registerPage(page);
    context.onStop(registration);
    context.onDispose(registration.dispose);
}
