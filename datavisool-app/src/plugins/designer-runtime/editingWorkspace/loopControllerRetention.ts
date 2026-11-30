/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {AbstractDesignerController} from '@datavisool/sdk/core';
import type DesignerManager from '../internal/designer/manager/DesignerManager.ts';
import {readRepeatedCanvasManager} from '../internal/framework/core/componentCanvasHost.ts';

/** Keep the owner alive while its child canvas is on the active editing path. */
export function shouldRetainLoopController(
    owner: DesignerManager,
    layerId: string,
    controller: AbstractDesignerController,
): boolean {
    const {layerConfigs, controllers} = owner.layerManager;
    const nested = readRepeatedCanvasManager(controller);
    return Boolean(layerConfigs[layerId]?.type === 'LoopContainer'
        && controllers[layerId] === controller
        && controller.config?.base?.id === layerId
        && controller.config?.base?.type === 'LoopContainer'
        && nested
        && owner.runtimeContext?.managerStore.managerStack.includes(nested));
}
