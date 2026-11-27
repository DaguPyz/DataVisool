/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {EditorReleaseOptions} from '@datavisool/sdk/plugin/contracts/editorProject';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {translateText} from '@/plugins/i18n/translate.ts';
import type {ReactNode} from 'react';
import {GlobalMessageContext} from '@/shared/feedback/GlobalMessageContext.ts';
import {fixtureGlobalMessage} from './support/globalMessageFixture.tsx';

const mocks = vi.hoisted(() => ({build: vi.fn(), post: vi.fn(), error: vi.fn(), success: vi.fn(), encrypt: vi.fn()}));
vi.mock('@/visloom/index.ts', () => ({getContext: () => ({get: () => ({post: mocks.post})})}));
vi.mock('@/util/ProjectUtil.ts', () => ({default: {cyclicBuildReleaseDependencies: mocks.build}}));
vi.mock('@/util/HybridCryptoUtil.ts', () => ({HybridCryptoUtil: {encryptRequest: mocks.encrypt}}));
vi.mock('@/util/ProjectDataCodecUtil.ts', () => ({default: {compressIfBeneficial: (value: string) => value}}));
vi.mock('@/shared/designer/EditorProjectContext.ts', async () => {
    const {publishProject} = await import('@/plugins/editor-project/release/publishProject.ts');
    return {
        useEditorProject: () => ({
            publish: (options: EditorReleaseOptions, signal: AbortSignal) =>
                publishProject({id: '1', name: '主项目', data: {}}, {}, options, signal, write => write()),
        }),
    };
});
vi.mock('@datavisool/ui', () => ({
    Dialog: ({children}: any) => <div>{children}</div>,
    Button: ({children, onClick}: any) => <button onClick={onClick}>{children}</button>,
    Input: ({value, onChange, placeholder}: any) => <input value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />,
    Switch: ({value, onChange}: any) => <button onClick={() => onChange(!value)}>切换加密</button>,
    Select: () => null,
    NumberInput: () => null,
    globalMessage: {messageApi: {error: mocks.error, success: mocks.success}},
}));

import ReleaseHdConfigImpl from '@/plugins/editor-project/release/ReleaseHdConfigImpl.tsx';

function Feedback({children}: {children: ReactNode}) {
    const service = {...fixtureGlobalMessage, error: mocks.error, success: mocks.success};
    return <GlobalMessageContext.Provider value={service}>{children}</GlobalMessageContext.Provider>;
}

describe('release dialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });
    afterEach(cleanup);

    it('shows a reference error and does not send a release request', async () => {
        const source = '引用的大屏不存在或无法读取：2';
        mocks.build.mockRejectedValue(new Error(source));
        render(<ReleaseHdConfigImpl onClose={vi.fn()} canEdit={() => true}/>, {wrapper: Feedback});
        fireEvent.click(screen.getByText('发布项目'));
        await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(<LocalizedText source={source}/>));
        expect(translateText('en-US', source)).toBe('The referenced screen does not exist or could not be read: 2');
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it('keeps the original password when an encrypted release needs to be retried', async () => {
        mocks.build.mockResolvedValue(undefined);
        mocks.encrypt.mockResolvedValue({ciphertext: 'test'});
        mocks.post.mockResolvedValueOnce(null).mockResolvedValueOnce('42');
        render(<ReleaseHdConfigImpl onClose={vi.fn()} canEdit={() => true}/>, {wrapper: Feedback});
        fireEvent.click(screen.getByText('切换加密'));
        fireEvent.change(screen.getByPlaceholderText('请输入访问密码'), {target: {value: 'secret'}});
        fireEvent.click(screen.getByText('发布项目'));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
        fireEvent.click(screen.getByText('发布项目'));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(2));
        expect(mocks.encrypt).toHaveBeenNthCalledWith(1, 'secret', expect.objectContaining({post: mocks.post}), expect.any(AbortSignal));
        expect(mocks.encrypt).toHaveBeenNthCalledWith(2, 'secret', expect.objectContaining({post: mocks.post}), expect.any(AbortSignal));
        expect(await screen.findByText('查看发布')).toBeInTheDocument();
    });
});
