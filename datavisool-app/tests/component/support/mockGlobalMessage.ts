/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ServiceType} from '@datavisool/sdk/plugin';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {VisloomContext} from '@/visloom/applicationContext.ts';
import {vi} from 'vitest';
import {fixtureGlobalMessage} from './globalMessageFixture.tsx';

vi.mock('@/visloom/applicationContext.ts', async importOriginal => {
    const runtime = await importOriginal<typeof import('@/visloom/applicationContext.ts')>();
    const context: VisloomContext = {
        get<Key extends string>(key: Key): ServiceType<Key> {
            if ((key as string) === globalMessageKey) return fixtureGlobalMessage as ServiceType<Key>;
            return runtime.getContext().get(key);
        },
    };
    return {...runtime, getContext: () => context};
});
