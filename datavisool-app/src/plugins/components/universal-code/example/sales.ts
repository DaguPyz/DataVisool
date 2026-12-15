/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import html from './sales.html?raw';
import css from './sales.css?raw';
import javascript from './sales.js.txt?raw';
import {builtins, type Program} from '../model.ts';

export function salesExample(): Program {
    return {
        html,
        css,
        javascript,
        actions: [
            {id: 'action_period', name: '切换周期'},
            {id: 'action_reset', name: '重置图表'},
        ],
        events: [
            {id: 'event_period', name: '周期已切换'},
            {id: 'event_day', name: '选中日期'},
        ],
        dependencies: [{name: 'echarts', version: builtins.echarts, source: 'builtin'}],
    };
}

export const sales = [
    4500, 6350, 5520, 8750, 7600, 10320, 12560, 8760, 7940, 9120, 6480, 9570, 11890, 10750, 13220, 14540, 10700, 9720,
    11640, 8220, 6930, 9560, 13870, 12400, 15060, 16440, 14350, 12900, 15300, 17800,
].map((sales, index) => ({
    date: '11/' + String(index + 1).padStart(2, '0'),
    sales,
    previous: Math.round(sales / (index < 23 ? 1.147 : 1.084)),
}));
