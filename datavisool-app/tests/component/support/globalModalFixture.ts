/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {vi} from 'vitest';
import {confirmUntilAborted} from '@/plugins/global-modal/confirmUntilAborted.ts';

export function createGlobalModalFixture(overrides: Partial<GlobalModalService> = {}): GlobalModalService {
    const open = () => vi.fn(() => 'fixture-modal');
    const service: GlobalModalService = {
        confirm: open(),
        confirmUntilAborted: (signal, cancelled, createConfig) => confirmUntilAborted(service, signal, cancelled, createConfig),
        info: open(),
        success: open(),
        error: open(),
        warning: open(),
        destroy: vi.fn(),
        ...overrides,
    };
    return service;
}
