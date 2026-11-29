/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useEffect, useMemo, useState, type ReactNode} from 'react';
import {Loading} from '@datavisool/ui';
import type {LayoutSceneId, LayoutScenes, LayoutService} from '@datavisool/sdk/plugin/contracts/layout';

interface Props<S extends LayoutSceneId> {
    service: Pick<LayoutService, 'openLayout'>;
    sceneId: S;
    projectId?: string;
    children(layout: LayoutScenes[S]): ReactNode;
}

/** Own the selected layout for one mounted page, including an asynchronous factory still loading on exit. */
export function SceneLayout<S extends LayoutSceneId>({service, sceneId, projectId, children}: Props<S>) {
    const visit = useMemo(() => ({service, sceneId, projectId}), [service, sceneId, projectId]);
    const [result, setResult] = useState<{visit: typeof visit} & ({layout: LayoutScenes[S]} | {error: unknown})>();
    useEffect(() => {
        const controller = new AbortController();
        const {signal} = controller;
        void visit.service.openLayout(visit.sceneId, {projectId: visit.projectId, signal}).then(
            layout => { if (!signal.aborted) setResult({visit, layout}); },
            error => { if (!signal.aborted) setResult({visit, error}); },
        );
        return () => controller.abort();
    }, [visit]);
    if (result?.visit !== visit) return <Loading/>;
    if ('error' in result) throw result.error;
    return <>{children(result.layout)}</>;
}
