/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, type ComponentType} from 'react';
import {
    getDefaultDesignerActions, getDefaultDesignerAiFeatureInfo, getDefaultDesignerEvents,
    type DesignerDefinition, type MenuInfo,
} from '@datavisool/sdk/core';
import type {ConfigPanelProps} from '@datavisool/sdk/host';
import type {
    DesignerReactComponent, DesignerReactMountProps,
} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ComponentBaseProps} from '@datavisool/sdk/types';

export interface ReactComponentDefinition extends DesignerDefinition {
    readonly loadView: DesignerReactComponent['loadView'];
    readonly behavior: DesignerReactMountProps['behavior'];
    readonly eventIds: readonly string[];
}

export function collectReactComponentDefinition<C extends ComponentBaseProps, V>(
    component: DesignerReactComponent<C, V>,
): ReactComponentDefinition {
    const {
        baseInfo, thumbnail, events, configPanels = [],
        createInitialConfig, loadView, getAiFeatureInfo, getAiStylePromptTs, ...behavior
    } = component;
    const menus: MenuInfo[] = [];
    const views = new Map<string, ComponentType<ConfigPanelProps>>();
    for (const panel of configPanels) {
        if (views.has(panel.key))
            throw new Error(`Component '${baseInfo.compKey}' declares configuration panel '${panel.key}' more than once.`);
        if (panel.menu) menus.push({...panel.menu, key: panel.key});
        views.set(panel.key, panel.load ? lazy(panel.load) : panel.View);
    }
    return {
        loadView,
        behavior,
        eventIds: events.flatMap(({id}) => id ? [id] : []),
        getBaseInfo: () => ({...baseInfo}),
        getChartImg: () => thumbnail,
        getInitConfig: createInitialConfig,
        getCategorize: () => null,
        getSubCategorize: () => null,
        getMenuList: () => menus.map(menu => ({...menu})),
        getMenuToConfigContentMap: () => Object.fromEntries(views),
        getEventList: () => [...getDefaultDesignerEvents(), ...events.map(event => ({...event}))],
        getActionList: getDefaultDesignerActions,
        getAiFeatureInfo() { return getAiFeatureInfo?.() ?? getDefaultDesignerAiFeatureInfo(this); },
        getAiStylePromptTs: getAiStylePromptTs ?? (() => ''),
    };
}
