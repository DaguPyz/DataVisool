/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';

// Static request helpers also serve calls that do not come from an activated business plugin.
let binding: {service: GlobalMessageService} | undefined;

export function bindRequestMessages(service: GlobalMessageService): () => void {
    const current = {service};
    binding = current;
    return () => {
        if (binding === current) binding = undefined;
    };
}

export function getRequestMessages(): GlobalMessageService | undefined {
    return binding?.service;
}
