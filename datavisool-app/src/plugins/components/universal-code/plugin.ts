/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {IconCode} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {DesignerMode} from '@datavisool/sdk/types';
import {designerLayerRenderersKey, type DesignerReactComponent} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {dynamicScriptsKey} from '@datavisool/sdk/plugin/contracts/dynamicScripts';
import {basePanel, dataPanel, filterPanel, animationPanel} from '@/shared/designer/componentConfigPanels.ts';
import type {CodeConfig} from './model.ts';
import type {CodeViewHandle} from './View.tsx';
import thumbnail from './thumbnail.svg';

const baseInfo = {compKey: 'UniversalCode', compName: '万能代码组件', categorize: 'other', width: 400, height: 260};

export function createUniversalCodePlugin(): Plugin {
    return {
        id: 'universal-code',
        name: baseInfo.compName,
        description: '用 HTML、CSS 和 JavaScript 创建可连接数据源和蓝图的组件。',
        logo: {type: 'icon', name: 'IconCode'},
        category: 'component',
        version: '0.1.0',
        requires: [designerLayerRenderersKey],
        runtimeRequires: [dynamicScriptsKey],
        provides: [],
        activate(context) {
            const component: DesignerReactComponent<CodeConfig, CodeViewHandle> = {
                baseInfo, thumbnail, events: [],
                createInitialConfig: () => ({
                    base: {id: '', type: baseInfo.compKey, name: baseInfo.compName},
                    code: {html: '', css: '', javascript: '', actions: [], events: [], dependencies: []},
                    data: {sourceType: 'static'},
                }),
                configPanels: [
                    {
                        key: 'code', menu: {name: '代码', icon: IconCode},
                        async load() {
                            const {default: Panel} = await import('./Editor.tsx');
                            return {default: props => createElement(Panel, {...props,
                                listResources: context.getOptional(dynamicScriptsKey)?.listResources,
                            })};
                        },
                    },
                    dataPanel, basePanel, animationPanel, filterPanel,
                ],
                loadView: () => import('./View.tsx').then(({CanvasView}) => ({default: CanvasView})),
                viewProps: ({config, mode}, emit) => {
                    const data = config?.data;
                    // A saved test result must not trigger live callbacks ahead of the real query.
                    const sample = mode === DesignerMode.EDIT || (data?.sourceType === 'static' && !data.staticData);
                    return {config: {code: config?.code, data: {value: sample ? data?.value : undefined}}, emit};
                },
                changesData({view}, data) { view?.changeData(data); },
                blueprint: {
                    ports: ({code}) => ({actions: code?.actions ?? [], events: code?.events ?? []}),
                    run(view, id, value) { view.runAction(id, value); },
                },
            };
            const withdraw = context.get(designerLayerRenderersKey).registerReactComponent(component);
            context.onStop({withdraw(scope) { if (scope === 'plugin') return withdraw(); }});
            context.onDispose(withdraw);
        },
    };
}
