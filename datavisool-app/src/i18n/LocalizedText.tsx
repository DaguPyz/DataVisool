/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';

interface LocalizedTextProps {
    source: string;
    values?: Record<string, string | number>;
}

/** Resolves a message when React renders it, including in an already-open dialog or notification. */
export function LocalizedText({source, values}: LocalizedTextProps) {
    const t = useDataVisoolUITranslate();
    return <>{t(source, values)}</>;
}
