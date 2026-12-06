/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconGrid, IconList} from '@datavisool/icons';
import type {WorkbenchListView} from './useWorkbenchListView';
import styles from './WorkbenchListViewSwitch.module.less';

interface WorkbenchListViewSwitchProps {
    value: WorkbenchListView;
    onChange: (value: WorkbenchListView) => void;
    label: string;
    translate: (source: string) => string;
}

export function WorkbenchListViewSwitch({value, onChange, label, translate}: WorkbenchListViewSwitchProps) {
    const cardLabel = translate('卡片视图');
    const listLabel = translate('列表视图');

    return (
        <div className={styles.viewSwitch} role="group" aria-label={label}>
            <button type="button" aria-pressed={value === 'cards'} aria-label={cardLabel} title={cardLabel}
                    onClick={() => onChange('cards')}>
                <IconGrid size={16}/>
            </button>
            <button type="button" aria-pressed={value === 'list'} aria-label={listLabel} title={listLabel}
                    onClick={() => onChange('list')}>
                <IconList size={16}/>
            </button>
        </div>
    );
}
