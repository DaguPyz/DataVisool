/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {GlobalMessageFixture} from './support/globalMessageFixture.tsx';

const backendRequest = vi.hoisted(() => ({get: vi.fn(async () => [{id: 'other-project', name: '另一个项目'}])}));
import {ScreenReferenceController} from '@/plugins/screen-reference/ScreenReferenceController';

import {ScreenReferenceConfig} from '@/plugins/screen-reference/ScreenReferenceConfig';

describe('screen reference GUI', () => {
    beforeEach(() => vi.mocked(backendRequest.get).mockClear());

    function fixture(screenId: string) {
        const controller = new ScreenReferenceController();
        controller.bindCanvas({} as never, backendRequest as never, {} as never);
        controller.config = {style: {screenId}};
        return Object.assign(controller, {update: vi.fn()});
    }

    it('updates the referenced project after selecting a search result', async () => {
        const controller = fixture('');
        render(<ScreenReferenceConfig controller={controller as never}/>, {wrapper: GlobalMessageFixture});
        fireEvent.click(screen.getByRole('combobox'));
        fireEvent.click(await screen.findByText('另一个项目'));
        expect(controller.update).toHaveBeenCalledWith({style: {screenId: 'other-project'}});
    });

    it('sends special characters in the search as part of the search value', async () => {
        const controller = fixture('one&two');
        render(<ScreenReferenceConfig controller={controller as never}/>, {wrapper: GlobalMessageFixture});
        const input = screen.getByRole('combobox');
        fireEvent.click(input);
        fireEvent.change(screen.getByPlaceholderText('请选择'), {target: {value: 'a&b=中文'}});
        await waitFor(() => {
            const calls = vi.mocked(backendRequest.get).mock.calls;
            const url = calls.map(([path]) => new URL(String(path), 'http://localhost'))
                .find(value => value.searchParams.get('search') === 'a&b=中文');
            expect(url?.searchParams.get('current')).toBe('one&two');
            expect(url?.searchParams.has('b')).toBe(false);
        });
    });
});
