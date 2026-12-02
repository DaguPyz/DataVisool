/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {fixtureGlobalMessage} from './support/globalMessageFixture.tsx';
import {withServiceLookup} from './support/pluginContextFixture.ts';
import React, {Suspense} from 'react';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';

const upload = vi.fn();
vi.mock('@datavisool/ui', () => {
    const Dragger = ({beforeUpload, children}: any) => {
        const file = new File(['cover'], 'cover.png', {type: 'image/png'});
        return <div><button type="button" onClick={() => beforeUpload(file, [file])}>选择测试封面</button>{children}</div>;
    };
    return {
        Button: ({children, onClick, disabled}: any) => <button type="button" onClick={onClick} disabled={disabled}>{children}</button>,
        Dialog: ({children}: any) => <div role="dialog">{children}</div>,
        Upload: {LIST_IGNORE: Symbol('LIST_IGNORE'), Dragger},
        globalMessage: {messageApi: {warning: vi.fn(), info: vi.fn(), error: vi.fn()}},
    };
});

import {createEditorProjectCoverPlugin} from '@/plugins/editor-project-cover/editorProjectCoverPlugin.ts';

const createCoverContext = () => {
    let stop: any;
    const overlays = new Map<string, React.ComponentType<any>>();
    const editorLayout = {
        registerOverlay: (overlay: {id: string; View: React.ComponentType<any>}) => {
            overlays.set(overlay.id, overlay.View);
            return () => overlays.delete(overlay.id);
        },
        openOverlay: () => true,
    };
    const context = {
        backendRequest: {upload},
        globalMessage: fixtureGlobalMessage,
        editorLayout,
        editorProjectActions: {registerProjectMenuItem: () => () => undefined},
        onStop: (participant: any) => { stop = participant; },
        onDispose: () => () => undefined,
    };
    createEditorProjectCoverPlugin().activate(withServiceLookup(context) as any);
    return {stop, overlays};
};

const originalCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const originalRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
afterEach(() => {
    cleanup();
    upload.mockReset();
    if (originalCreateObjectUrl) Object.defineProperty(URL, 'createObjectURL', originalCreateObjectUrl);
    else delete (URL as any).createObjectURL;
    if (originalRevokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectUrl);
    else delete (URL as any).revokeObjectURL;
});

it('uploads to the root project and waits for the upload before the cover plugin stops', async () => {
    Object.defineProperty(URL, 'createObjectURL', {configurable: true, value: vi.fn(() => 'blob:cover-fixture')});
    Object.defineProperty(URL, 'revokeObjectURL', {configurable: true, value: vi.fn()});
    let finishUpload!: (result: string) => void;
    upload.mockReturnValue(new Promise(resolve => { finishUpload = resolve; }));
    const {stop, overlays} = createCoverContext();
    const CoverOverlay = overlays.get('project.cover')!;
    const onClose = vi.fn();
    const project = {editing: {read: () => ({rootId: 'root-project', activeId: 'subproject', nested: false})}};
    render(<Suspense fallback={null}><CoverOverlay onClose={onClose} project={project}/></Suspense>);

    await screen.findByRole('button', {name: '选择测试封面'});
    fireEvent.click(screen.getByRole('button', {name: '选择测试封面'}));
    fireEvent.click(screen.getByRole('button', {name: '保存封面'}));
    await waitFor(() => expect(upload).toHaveBeenCalledOnce());
    const [[url, form]] = upload.mock.calls;
    expect(url).toBe('/api/project/cover');
    expect(form.get('id')).toBe('root-project');
    expect(form.get('file')).toMatchObject({name: 'cover.png', type: 'image/png'});

    stop.pause('plugin');
    let prepared = false;
    const preparation = stop.prepare('plugin').then(() => { prepared = true; });
    await act(async () => { await Promise.resolve(); });
    expect(prepared).toBe(false);

    await act(async () => { finishUpload('/cover/cover.png'); });
    await preparation;
    expect(prepared).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
});
