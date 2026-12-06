/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useState} from 'react';

export type WorkbenchListView = 'cards' | 'list';

export function useWorkbenchListView(storageKey: string, defaultView: WorkbenchListView = 'cards') {
    const [view, setView] = useState<WorkbenchListView>(() => {
        try {
            const saved = localStorage.getItem(storageKey);
            return saved === 'cards' || saved === 'list' ? saved : defaultView;
        } catch {
            return defaultView;
        }
    });

    const changeView = (nextView: WorkbenchListView) => {
        if (nextView === view) return;
        setView(nextView);
        try {
            localStorage.setItem(storageKey, nextView);
        } catch {
            // The selection still applies for the current visit.
        }
    };

    return [view, changeView] as const;
}
