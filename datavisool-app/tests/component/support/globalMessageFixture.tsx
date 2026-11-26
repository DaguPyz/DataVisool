/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {GlobalMessageContext} from '@/shared/feedback/GlobalMessageContext.ts';

export const fixtureGlobalMessage: GlobalMessageService = {
    open: () => 'fixture-message',
    success: async () => {},
    info: async () => {},
    warning: async () => {},
    error: async () => {},
    destroy: () => {},
};

export function GlobalMessageFixture({children}: {children: ReactNode}) {
    return <GlobalMessageContext.Provider value={fixtureGlobalMessage}>{children}</GlobalMessageContext.Provider>;
}
