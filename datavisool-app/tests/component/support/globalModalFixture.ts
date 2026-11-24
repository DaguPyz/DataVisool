/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {vi} from 'vitest';

export function createGlobalModalFixture(overrides: Partial<GlobalModalService> = {}): GlobalModalService {
    const open = () => vi.fn(() => 'fixture-modal');
    return {
        confirm: open(),
        info: open(),
        success: open(),
        error: open(),
        warning: open(),
        destroy: vi.fn(),
        ...overrides,
    };
}
