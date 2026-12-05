import type {PluginContext} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

export function activate(context: PluginContext) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = new URL('./chart.css', import.meta.url).href;
    document.head.append(style);
    context.onDispose(() => style.remove());
    context.onDispose(context.get(designerLayerRenderersKey).registerReactComponent({
        baseInfo: {compName: '销售条形图', compKey: 'SalesChart', categorize: 'chart', width: 160, height: 48},
        thumbnail: new URL('./bars.svg', import.meta.url).href,
        events: [],
        createInitialConfig: () => ({base: {id: '', name: '销售条形图', type: 'SalesChart'}}),
        loadView: () => import('./SalesChart'),
    }));
}
