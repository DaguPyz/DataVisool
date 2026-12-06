/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import {WorkbenchListViewSwitch} from './WorkbenchListViewSwitch';
import type {WorkbenchListView} from './useWorkbenchListView';
import styles from './WorkbenchManagement.module.less';

interface WorkbenchManagementHeaderProps {
    title: string;
    total: number;
    view: WorkbenchListView;
    onViewChange: (view: WorkbenchListView) => void;
    translate: (source: string) => string;
    children: ReactNode;
}

export function WorkbenchManagementHeader({title, total, view, onViewChange, translate, children}: WorkbenchManagementHeaderProps) {
    return (
        <header className={styles.header}>
            <div className={styles.title}>
                <h1>{title}</h1>
                <p>{translate('共 {total} 条').replace('{total}', String(total))}</p>
            </div>
            <div className={styles.tools}>
                <WorkbenchListViewSwitch value={view} onChange={onViewChange}
                                         label={translate('切换视图')} translate={translate}/>
                {children}
            </div>
        </header>
    );
}
