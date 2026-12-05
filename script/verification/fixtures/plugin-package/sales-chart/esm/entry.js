import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

export function activate(context) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./chart.css', import.meta.url).href;
    document.head.append(link);
    context.onDispose(() => link.remove());
    context.onDispose(context.get(designerLayerRenderersKey).registerReactComponent({
        baseInfo: {compName: '销售条形图', compKey: 'SalesChart', categorize: 'chart', width: 160, height: 48},
        thumbnail: new URL('./bars.svg', import.meta.url).href,
        events: [],
        configPanels: [],
        createInitialConfig: () => ({base: {id: '', name: '销售条形图', type: 'SalesChart'}}),
        loadView: () => import('./view.js'),
    }));
}
