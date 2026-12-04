/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useState} from 'react';
import {cloneDeep, isEqual} from 'lodash';

/** Preserve an unsaved draft until its corresponding saved value changes. */
export function useConfigDraft<Source, Draft>(source: Source, initialize: (source: Source) => Draft) {
    const createDraft = () => ({source: cloneDeep(source), draft: {current: initialize(cloneDeep(source))}});
    const [state, setState] = useState(createDraft);
    if (!isEqual(state.source, source)) {
        const next = createDraft();
        setState(next);
        return next.draft;
    }
    return state.draft;
}
