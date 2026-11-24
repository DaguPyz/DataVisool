/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createContext, useContext} from 'react';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';

export const GlobalMessageContext = createContext<GlobalMessageService | undefined>(undefined);

export function useGlobalMessage(): GlobalMessageService {
    const service = useContext(GlobalMessageContext);
    if (!service) throw new Error('Global message service is missing.');
    return service;
}
