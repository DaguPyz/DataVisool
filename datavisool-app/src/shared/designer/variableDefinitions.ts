/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IdGenerate} from '@datavisool/sdk';
import type {DesignerVariableModelChange} from '@datavisool/sdk/plugin/contracts/designerModel';
import type {IGlobalVariable} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import DataUtil from '@/util/DataUtil.ts';

export function applyVariableDefinition(
    data: IGlobalVariable,
    variables: Readonly<Record<string, IGlobalVariable>>,
): DesignerVariableModelChange {
    const {id, value, reRender, triggerSource} = data;
    const key = data.key?.trim();
    if (!key) return {result: 'missing-name'};
    if (Object.values(variables).some(variable => variable.id !== id && variable.key === key))
        return {result: 'duplicate-name'};

    const previous = id && Object.hasOwn(variables, id) ? variables[id] : undefined;
    if (id && !previous) return {result: 'missing-variable'};
    const initialValue = value !== undefined
        ? value
        : triggerSource?.sourceType === 'static'
            ? DataUtil.getStaticData(triggerSource.staticData)
            : previous?.value;
    return {
        result: 'saved',
        variable: cloneDeep({
            id: id || IdGenerate.generateId(),
            key,
            value: initialValue,
            triggerSource: triggerSource || previous?.triggerSource,
            bindTarget: previous?.bindTarget ?? [],
            reRender: reRender ?? previous?.reRender ?? false,
        }),
    };
}
