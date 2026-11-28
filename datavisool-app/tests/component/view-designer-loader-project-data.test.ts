import {beforeEach, describe, expect, it, vi} from 'vitest';
import {DesignerMode} from '@datavisool/sdk/types';

const getProjectData = vi.hoisted(() => vi.fn());

vi.mock('@/api/engineering/BaseApi.ts', () => ({BaseApi: class {getProjectData = getProjectData;}}));
import {projectLoaderStrategy} from './support/projectLoaderFixture.ts';

async function readProject(id: string) {
    const strategy = await projectLoaderStrategy(DesignerMode.PREVIEW, {} as never);
    const input = await strategy.open(id, {signal: new AbortController().signal, referenced: false});
    return input?.readProject();
}

describe('preview project loading', () => {
    beforeEach(() => getProjectData.mockReset());

    it('returns no project when the authenticated request returns no data', async () => {
        getProjectData.mockResolvedValue(null);

        await expect(readProject('missing')).resolves.toBeNull();
    });

    it('uses the returned project identity for a valid project', async () => {
        const data = {layers: []};
        getProjectData.mockResolvedValue({id: '42', name: '示例项目', data});

        await expect(readProject('42')).resolves.toEqual({id: '42', name: '示例项目', data});
    });
});
