/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {AbstractController, AbstractDesignerController} from '@datavisool/sdk/core';
import type {DesignerFontOption} from '@datavisool/sdk/host';

export interface ConfigType<T extends AbstractController = AbstractDesignerController> {
    controller: T;
    fontOptions?: readonly DesignerFontOption[];
}
