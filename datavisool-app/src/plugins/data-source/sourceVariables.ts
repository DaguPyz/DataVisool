/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {cloneDeep} from 'lodash';
import type {DataSourceRuntimeContext} from '@datavisool/sdk/plugin/contracts/dataSources';

const expressionPattern = /#\{([-_0-9a-zA-Z]+)}/g;

export function variableExpressions(value: string): string[] {
    return Array.from(value.matchAll(expressionPattern), match => match[1]);
}

export function prepareVariableConfig<T>(
    config: T, textFields: readonly string[], jsonFields: readonly string[],
    readVariable: DataSourceRuntimeContext['readVariableByKey'], reportMissing?: (key: string) => void,
): T {
    if (!config || typeof config !== 'object' || Array.isArray(config)) return config;
    const result = cloneDeep(config) as Record<string, unknown>;
    const replace = (value: string) => value.replace(expressionPattern, (expression, key: string) => {
        const variable = readVariable(key);
        if (variable) return String(variable.value ?? '');
        reportMissing?.(key);
        return expression;
    });
    for (const key of textFields) {
        const value = result[key];
        if (typeof value === 'string') result[key] = replace(value);
    }
    for (const key of jsonFields) {
        const value = result[key];
        const serialized = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value || '');
        if (variableExpressions(serialized).some(key => readVariable(key))) {
            result[key] = JSON.parse(replace(serialized));
        } else if (reportMissing) {
            variableExpressions(serialized).forEach(reportMissing);
        }
    }
    return result as T;
}
