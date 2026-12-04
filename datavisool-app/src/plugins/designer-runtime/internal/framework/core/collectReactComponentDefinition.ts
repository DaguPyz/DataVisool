/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {
    getDefaultDesignerActions, getDefaultDesignerAiFeatureInfo, getDefaultDesignerEvents, getDefaultDesignerMenus,
    type DesignerDefinition,
} from '@datavisool/sdk/core';
import {AnimationConfig, BaseInfo, DataConfig, FilterConfig, ThemeConfig} from '@datavisool/sdk/host';
import type {
    DesignerReactComponent, DesignerReactConfigPanel, DesignerReactMountProps,
} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ComponentBaseProps} from '@datavisool/sdk/types';

const hostPanels = {base: BaseInfo, animation: AnimationConfig, theme: ThemeConfig, filter: FilterConfig, data: DataConfig};
const defaultPanels: readonly DesignerReactConfigPanel[] = ['base', 'animation', 'theme', 'filter'];

export interface ReactComponentDefinition extends DesignerDefinition {
    readonly loadView: DesignerReactComponent['loadView'];
    readonly behavior: DesignerReactMountProps['behavior'];
    readonly eventIds: readonly string[];
}

export function collectReactComponentDefinition<C extends ComponentBaseProps, V>(
    component: DesignerReactComponent<C, V>,
): ReactComponentDefinition {
    const {
        baseInfo, thumbnail, events, panels = defaultPanels, dataMenu,
        createInitialConfig, loadView, loadStylePanel, getAiFeatureInfo, getAiStylePromptTs, ...behavior
    } = component;
    const StylePanel = lazy(loadStylePanel);
    return {
        loadView,
        behavior,
        eventIds: events.flatMap(({id}) => id ? [id] : []),
        getBaseInfo: () => ({...baseInfo}),
        getChartImg: () => thumbnail,
        getInitConfig: createInitialConfig,
        getCategorize: () => null,
        getSubCategorize: () => null,
        getMenuList: () => getDefaultDesignerMenus().filter(({key}) => key === 'style' || (key === 'data' && dataMenu)),
        getMenuToConfigContentMap: () => ({style: StylePanel, ...Object.fromEntries(panels.map(key => [key, hostPanels[key]]))}),
        getEventList: () => [...getDefaultDesignerEvents(), ...events.map(event => ({...event}))],
        getActionList: getDefaultDesignerActions,
        getAiFeatureInfo() { return getAiFeatureInfo?.() ?? getDefaultDesignerAiFeatureInfo(this); },
        getAiStylePromptTs: getAiStylePromptTs ?? (() => ''),
    };
}
