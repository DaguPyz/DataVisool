/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';

export const fixtureGlobalMessage: GlobalMessageService = {
    open: () => 'fixture-message',
    success: async () => {},
    info: async () => {},
    warning: async () => {},
    error: async () => {},
    destroy: () => {},
};
