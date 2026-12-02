/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, vi} from 'vitest';
import {withServiceLookup} from './support/pluginContextFixture.ts';
import type {PluginContext} from '@datavisool/sdk/plugin';
import {BackendRequestError, type BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {createBackendRequestPlugin} from '@/plugins/backend-request/backendRequestPlugin.ts';

const transport = vi.hoisted(() => vi.fn());
vi.mock('axios', () => ({default: Object.assign(transport, {isCancel: () => false})}));

function json(data: unknown, status = 200) {
    return {status, statusText: '', headers: {'content-type': 'application/json'}, data: {text: async () => JSON.stringify(data)}};
}

function fixture() {
    transport.mockReset();
    let request: BackendRequestService | undefined;
    let dispose = () => {};
    let owner: {id: string; token: string} | null = {id: 'first', token: 'first-token'};
    const removeUser = vi.fn(() => { owner = null; });
    const navigate = vi.fn(async () => {});
    const error = vi.fn();
    createBackendRequestPlugin({loginPath: '/login'}).activate(withServiceLookup({
        session: {getUserInfo: () => owner, removeUser},
        globalMessage: {error},
        router: {navigate, getLocation: () => ({pathname: '/home/console'})},
        provide: (_: string, service: BackendRequestService) => { request = service; },
        onDispose: (cleanup: () => void) => { dispose = cleanup; },
    }) as unknown as PluginContext);
    return {request: request!, removeUser, navigate, error, dispose: () => dispose(), setOwner: (next: typeof owner) => { owner = next; }};
}

test('adds the current session token and sends public requests without an Authorization header', async () => {
    const {request, setOwner} = fixture();
    transport.mockResolvedValue(json({code: 200, msg: '', data: {value: 2}}));
    expect(await request.getOrThrow('/api/settings?tab=account')).toEqual({value: 2});
    expect(transport.mock.lastCall?.[0]).toMatchObject({url: '/api/settings?tab=account', headers: {authorization: 'Bearer first-token'}});

    setOwner({id: 'second', token: 'second-token'});
    await request.post('/api/settings', {value: 3});
    expect(transport.mock.lastCall?.[0]).toMatchObject({data: {value: 3}, headers: {authorization: 'Bearer second-token'}});
    await request.get('/api/release/view', {auth: 'anonymous', headers: {Authorization: 'unexpected'}});
    expect(transport.mock.lastCall?.[0].headers).not.toHaveProperty('authorization');
    await expect(request.get('https://example.com/api/settings')).rejects.toThrow(TypeError);
    await expect(request.get('/api/%2e%2e/download')).rejects.toThrow(TypeError);
    expect(transport).toHaveBeenCalledTimes(3);
});

test('returns plain response data and handles silent, reported and thrown errors', async () => {
    const {request, error} = fixture();
    const file = new Blob(['fixture']);
    transport.mockResolvedValueOnce({status: 200, headers: {'content-type': 'application/zip'}, data: file});
    expect(await request.post('/api/export/project', {})).toBe(file);
    const response = {code: 500, msg: '保存失败'};
    transport.mockResolvedValue(json(response));
    await expect(request.getOrThrow('/api/settings', {suppressErrorMessage: true})).rejects.toMatchObject(new BackendRequestError(500, '保存失败'));
    expect(error).not.toHaveBeenCalled();
    const suppressErrorMessage = vi.fn(() => false);
    expect(await request.post('/api/settings', {}, {suppressErrorMessage})).toBeNull();
    expect(suppressErrorMessage).toHaveBeenCalledWith(response);
    expect(error).toHaveBeenCalledOnce();
});

test('ignores a previous account response and expires the current session once', async () => {
    const {request, setOwner, removeUser, navigate, error} = fixture();
    const expired = json({code: 10002, msg: '登录过期'}, 401);
    transport.mockResolvedValue(expired);
    const stale = request.get('/api/projects');
    setOwner({id: 'second', token: 'second-token'});
    expect(await stale).toBeNull();
    expect(removeUser).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();

    await Promise.all([request.get('/api/projects'), request.get('/api/roles')]);
    expect(removeUser).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/login', {replace: true});
    expect(error).toHaveBeenCalledOnce();
});

test('forwards multipart progress and suppresses response and progress after cancellation', async () => {
    const {request, removeUser, error} = fixture();
    let complete!: (response: unknown) => void;
    transport.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    const signal = new AbortController();
    const form = new FormData();
    form.append('files', new Blob(['fixture']), 'video.mp4');
    const onProgress = vi.fn();
    const pending = request.upload('/api/video/upload', form, {
        signal: signal.signal, onProgress, headers: {'Content-Type': 'multipart/form-data'},
    });
    const config = transport.mock.lastCall![0];
    expect(config.data).toBe(form);
    expect(config.headers).toEqual({authorization: 'Bearer first-token'});
    config.onUploadProgress({loaded: 25, total: 100});
    signal.abort();
    expect(config.signal.aborted).toBe(true);
    config.onUploadProgress({loaded: 100, total: 100});
    expect(onProgress).toHaveBeenCalledExactlyOnceWith(25);
    complete(json({code: 10002, msg: '登录过期'}));
    expect(await pending).toBeNull();
    expect(removeUser).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
});

test('aborts pending requests when the plugin is disposed', async () => {
    const {request, dispose} = fixture();
    transport.mockImplementation(({signal}) => new Promise(resolve => {
        signal.addEventListener('abort', () => resolve(json({code: 200, msg: ''})), {once: true});
    }));
    const pending = request.getOrThrow('/api/settings');
    dispose();
    await expect(pending).rejects.toMatchObject({name: 'AbortError'});
    expect(await request.get('/api/settings')).toBeNull();
    expect(transport).toHaveBeenCalledOnce();
});
