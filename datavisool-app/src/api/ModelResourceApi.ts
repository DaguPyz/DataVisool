/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

export interface IThreeDModelResource {
    id?: string;
    name?: string;
    url?: string;
    size?: number;
    type?: string;
    userId?: string;
    isCompressed?: number; // 0: 否, 1: 是
    createTime?: string;
}

export const modelResourcePagePath = '/api/model/page';

/** ZIP 资源的 URL 指向包内入口文件，资源显示名可由用户修改。 */
export function modelResourceFormat(resource: IThreeDModelResource) {
    for (const value of [resource.url, resource.name]) {
        const extension = value?.split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase();
        if (extension === 'glb' || extension === 'gltf' || extension === 'obj' || extension === 'fbx') return extension;
    }
}
