/*
 * Copyright © 2023–2026 xiaopujun. All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '../context/DataVisoolUIContext';

export interface LocalizedTextProps {
    source: string;
    values?: Record<string, string | number>;
}

/** Resolves a message when React renders it, including in an already-open dialog or notification. */
export function LocalizedText({source, values}: LocalizedTextProps) {
    const translate = useDataVisoolUITranslate();
    return <>{translate(source, values)}</>;
}
