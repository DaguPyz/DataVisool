/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, describe, expect, it} from 'vitest';
import {registerLegacyRemoteBaseUrl} from '@/plugins/project-loading/remoteComponentBridge.ts';

const originalBaseUrlMap = Object.getOwnPropertyDescriptor(window, '__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__');

afterEach(() => {
    if (originalBaseUrlMap)
        Object.defineProperty(window, '__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__', originalBaseUrlMap);
    else
        delete (window as any).__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__;
});

describe('project-loading remote component base URLs', () => {
    it.each(['older', 'newer'])('restores the original mapping after overlapping owners close %s first', first => {
        window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__ = {sharedEntry: '/legacy/'};
        const releaseOlder = registerLegacyRemoteBaseUrl({}, 'sharedEntry', '/older/');
        const releaseNewer = registerLegacyRemoteBaseUrl({}, 'sharedEntry', '/newer/');
        try {
            if (first === 'older') {
                releaseOlder();
                expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.sharedEntry).toBe('/newer/');
                releaseNewer();
            } else {
                releaseNewer();
                expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.sharedEntry).toBe('/older/');
                releaseOlder();
            }
            expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.sharedEntry).toBe('/legacy/');
        } finally {
            releaseOlder();
            releaseNewer();
        }
    });

    it('keeps unrelated mappings when a project releases its resource', () => {
        const previous = {sharedEntry: '/legacy/', unrelatedEntry: '/external/'};
        window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__ = previous;
        const release = registerLegacyRemoteBaseUrl({}, 'sharedEntry', '/project/');
        release();

        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__).toEqual(previous);
    });
});
