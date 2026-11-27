/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {getContext} from '@/visloom/index.ts';

export function getEditorAiRequest() {
    return getContext().get('backendRequest');
}
