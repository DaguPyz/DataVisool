/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerProjectSnapshot} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import ProjectDataCodecUtil from '@/util/ProjectDataCodecUtil.ts';
import ProjectUtil from '@/util/ProjectUtil.ts';

export function serializeProjectSnapshot(snapshot: DesignerProjectSnapshot) {
    return {
        id: snapshot.id,
        dataJson: ProjectDataCodecUtil.compressIfBeneficial(ProjectUtil.serializeProjectData(snapshot.data)),
    };
}
