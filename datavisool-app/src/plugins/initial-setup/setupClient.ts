/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {readSetupStatus, SetupApiError, type SetupStatus} from './setupStatus.ts';

export type DatabaseType = 'mysql' | 'postgresql' | 'sqlserver';
export type DatabaseKind = 'empty' | 'existing';

export interface DatabaseFields {
    type: DatabaseType;
    host: string;
    port: string;
    database: string;
    username: string;
    password: string;
    trustServerCertificate?: boolean;
}

export async function postSetup(path: string, body: object, signal: AbortSignal) {
    const response = await fetch('/api/setup/' + path, {
        method: 'POST',
        cache: 'no-store',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body),
        signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    });
    const result = await response.json();
    if (!response.ok) throw new SetupApiError(result.error ?? 'invalid_request', result.detail);
    return result;
}

export async function awaitSetup(signal: AbortSignal, update: (status: SetupStatus) => void) {
    const deadline = Date.now() + 180_000;
    while (!signal.aborted && Date.now() < deadline) {
        // The setup listener releases the port just before the formal service binds it.
        const status = await readSetupStatus(signal).catch(() => undefined);
        if (status) {
            update(status);
            if (status.status === 'ready') return true;
            if (status.status === 'setup_required') return false;
        }
        await new Promise(resolve => window.setTimeout(resolve, 750));
    }
    if (signal.aborted) return false;
    throw new SetupApiError('status_unavailable');
}
