/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useEffect, useState} from 'react';
import type {PrivateAssetAccess, LibraryResource, ResourceImpact} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';

export function ResourceDeletionImpact({assets, type, ids}: {assets: PrivateAssetAccess; type: LibraryResource; ids: readonly string[]}) {
    const [impact, setImpact] = useState<ResourceImpact | null>();
    useEffect(() => {
        const controller = new AbortController();
        assets.impact(type, ids, controller.signal).then(
            result => { if (!controller.signal.aborted) setImpact(result); },
            () => { if (!controller.signal.aborted) setImpact(null); },
        );
        return () => controller.abort();
    }, [assets, type, ids]);

    return <>
        <p>确定从资源库移除吗？已发布的版本会保留，未保存的修改可能受影响。</p>
        {impact ? <p>当前文件被 {impact.projects} 个项目、{impact.templates} 个模板和 {impact.releases} 次发布引用。</p>
            : <p>{impact === null ? '暂时无法查询引用数量。' : '正在查询引用…'}</p>}
        {['FONT', 'COMPONENT', 'SCRIPT'].includes(type) && <p>按名称或类型加载的资源不计入固定引用，移除后可能影响编辑和下次发布。</p>}
    </>;
}
