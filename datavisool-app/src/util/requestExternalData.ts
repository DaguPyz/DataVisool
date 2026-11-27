/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import axios from 'axios';

/** Send a user-configured data source request with its own headers and raw response. */
export async function requestExternalData(
    url: string, method: string, headers: Record<string, string>, params: FormData | Record<string, unknown>,
): Promise<unknown> {
    const verb = method.toUpperCase();
    const query = verb === 'GET' && params && Object.keys(params).length
        ? new URLSearchParams(params as Record<string, string>).toString() : undefined;
    const requestHeaders = {...headers};
    if (verb !== 'GET' && params && !Object.keys(requestHeaders).some(key => key.toLowerCase() === 'content-type'))
        requestHeaders['Content-Type'] = 'application/json';
    try {
        const response = await axios<Blob>({
            url: query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url,
            method: verb,
            headers: requestHeaders,
            data: verb === 'GET' ? undefined : params,
            responseType: 'blob',
        });
        const contentType = String(response.headers['content-type'] ?? '').toLowerCase();
        if (contentType.includes('/json') || contentType.includes('+json')) return JSON.parse(await response.data.text());
        if (contentType.startsWith('text/')) return await response.data.text();
        return response.data;
    } catch (error) {
        if (!axios.isCancel(error)) console.error('数据源请求失败。', error);
        return null;
    }
}
