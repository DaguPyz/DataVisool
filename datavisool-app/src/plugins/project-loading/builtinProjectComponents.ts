/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ProjectComponentDefinition} from '@datavisool/sdk/plugin/contracts/projectLoading';
import AbstractDesignerDefinition from '@/framework/core/AbstractDesignerDefinition.ts';

const modules = import.meta.glob<{default?: ProjectComponentDefinition}>('/src/comps/**/*.ts', {eager: true});

export const builtinProjectComponents = Object.values(modules)
    .map(module => module.default)
    .filter((definition): definition is ProjectComponentDefinition =>
        Boolean(definition && AbstractDesignerDefinition.isPrototypeOf(definition)));
