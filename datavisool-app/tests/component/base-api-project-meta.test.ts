/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {describe, expect, it, vi, beforeEach} from 'vitest'

const backendRequest = {get: vi.fn(), post: vi.fn(), upload: vi.fn()}

import {BaseApi} from '@/api/engineering/BaseApi.ts'

describe('BaseApi.getProjectMeta', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('loads project meta and parses pid/dataJson', async () => {
        backendRequest.get.mockResolvedValue({
            id: 'child-1',
            name: '子项目',
            pid: 'root-1',
            dataJson: '{"layerManager":{"elemConfigs":{"screen":{"base":{"type":"ScreenReference"},"style":{"screenId":"ref-1"}}}}}'
        })

        const api = new BaseApi(backendRequest)
        const result = await api.getProjectMeta('child-1')

        expect(backendRequest.get).toHaveBeenCalledWith('/api/project/getProjectInfo/child-1', undefined)
        expect(result).toEqual({
            id: 'child-1',
            name: '子项目',
            pid: 'root-1',
            data: {
                layerManager: {
                    elemConfigs: {
                        screen: {
                            base: {type: 'ScreenReference'},
                            style: {screenId: 'ref-1'}
                        }
                    }
                }
            }
        })
    })

    it('returns null when project meta endpoint returns null', async () => {
        backendRequest.get.mockResolvedValue(null)

        const api = new BaseApi(backendRequest)
        const result = await api.getProjectMeta('missing')

        expect(result).toBeNull()
    })
})
