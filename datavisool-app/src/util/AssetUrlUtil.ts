/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

export default class AssetUrlUtil {
    public static toLoadableUrl(url?: string | null): string {
        const value = (url || '').trim();
        if (typeof window !== 'undefined' && (value.startsWith('/') || value.startsWith('./') || value.startsWith('../'))) {
            return new URL(value, window.location.origin).href;
        }
        return value;
    }
}
