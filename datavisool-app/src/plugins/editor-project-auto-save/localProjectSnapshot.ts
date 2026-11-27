/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerProjectSnapshot} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {serializeProjectSnapshot} from '@/shared/designer/serializeProjectSnapshot.ts';
import ProjectDataCodecUtil from '@/util/ProjectDataCodecUtil.ts';
import ProjectUtil from '@/util/ProjectUtil.ts';
import {singleSave} from './AutoSaveManager.ts';

export function saveLocalProjectSnapshot(
    key: string,
    snapshot: DesignerProjectSnapshot,
    meta: {id: string; name?: string},
) {
    return singleSave(key, () => JSON.stringify(serializeProjectSnapshot(snapshot)), () => meta);
}

export function readLocalProjectSnapshot(content: string) {
    const snapshot = JSON.parse(content);
    if (typeof snapshot?.dataJson !== 'string') return;
    const decoded = ProjectDataCodecUtil.decompressIfNeeded(snapshot.dataJson);
    const data = ProjectUtil.deserializeProjectData(decoded);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const id = typeof snapshot.id === 'string' && snapshot.id ? snapshot.id : undefined;
    return {id, data};
}
