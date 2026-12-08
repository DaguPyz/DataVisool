/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Page} from '@playwright/test';

type BlueprintLink = readonly [output: string, input: string];
export const connectionButton = 'open-connection';

export function blueprintEvents(page: Page) {
    return page.evaluate(() => (Reflect.get(window, 'blueprintTransportEvents') ?? []) as Array<[string, unknown]>);
}

export function communicationBlueprint(nodeId: string, type: string, nodeConfig: Record<string, unknown>, links: BlueprintLink[]) {
    const buttons = [
        {id: connectionButton, label: '建立测试连接'},
        {id: 'send-reading', label: '发送测试数据'},
    ];
    const handlers = ['open', 'message', 'close'].map(event => ({
        id: `track-${event}`, type: 'BPLogicalProcessNode', name: event,
        handler: `value => { (globalThis.blueprintTransportEvents ??= []).push([${JSON.stringify(event)}, ${event === 'message' ? 'value' : 'value?.base?.id'}]); }`,
    }));
    const nodes = [
        {id: nodeId, type, name: nodeId, nodeConfig},
        {id: 'make-payload', type: 'BPLogicalProcessNode', name: '待发送数据', handler: '() => ({reading: 42})'},
        ...handlers,
    ];
    const connections: Record<string, string[]> = {};
    for (const [output, input] of links) (connections[output] ??= []).push(input);

    return {
        canvasManager: {width: 960, height: 540, adaptationType: 'none'},
        layerManager: {
            layerHeader: buttons[0].id, layerTail: buttons[1].id,
            layerConfigs: Object.fromEntries(buttons.map(({id, label}, index) => [id, {
                id, type: 'BaseButton', name: label, x: 30, y: 30 + index * 70, width: 190, height: 45, order: 2 - index,
                prev: buttons[index - 1]?.id, next: buttons[index + 1]?.id,
            }])),
            elemConfigs: Object.fromEntries(buttons.map(({id, label}) => [id, {
                base: {id, type: 'BaseButton', name: label}, style: {content: label},
            }])),
        },
        bluePrintManager: [{
            pageId: 'test-transport', pageName: '通信节点',
            bpNodeConfigMap: Object.fromEntries(nodes.map(node => [node.id, node])),
            bpNodeLayoutMap: Object.fromEntries(nodes.map(({id, type}, index) => [id, {id, type, position: {x: index * 150, y: 0}}])),
            bpAPMap: connections, bpAPLineMap: {}, bpLines: {},
        }],
    };
}
