/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ProjectComponentDefinition} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {AbstractDesignerDefinition} from '@datavisool/sdk/core';

// ECharts and maps still use project loading. Canvas plugins register during Visloom activation.
const modules = import.meta.glob<{default?: ProjectComponentDefinition}>([
    '/src/comps/echarts/**/*.ts',
    '/src/comps/map/**/*.ts',
    '/src/comps/maplibre-gis/**/*.ts',
], {eager: true});

export const builtinProjectComponents = Object.values(modules)
    .map(module => module.default)
    .filter((definition): definition is ProjectComponentDefinition =>
        Boolean(definition && AbstractDesignerDefinition.isPrototypeOf(definition)));
