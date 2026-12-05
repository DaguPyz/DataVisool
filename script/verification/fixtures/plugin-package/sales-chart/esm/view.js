import {useId} from 'react';
import {jsx} from 'react/jsx-runtime';

export default function SalesChart() {
    return jsx('img', {id: useId(), className: 'sales-chart', alt: '销售条形图', src: new URL('./bars.svg', import.meta.url).href});
}
