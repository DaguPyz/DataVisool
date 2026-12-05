/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerReactController, DesignerReactMountProps} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';
import ComponentUtil from '@/util/ComponentUtil.ts';
import type {ReactComponentDefinition} from './collectReactComponentDefinition.ts';

export async function mountReactComponent(
    definition: ReactComponentDefinition,
    props: Omit<DesignerReactMountProps, 'eventIds' | 'behavior'>,
    signal: AbortSignal,
): Promise<DesignerReactController | null> {
    if (signal.aborted) return null;
    let release: (() => void) | undefined;
    try {
        const {default: View} = await definition.loadView();
        if (signal.aborted) return null;
        const rendering = ComponentUtil.createAndRender<DesignerReactController, DesignerReactMountProps>(
            props.container, typeof View === 'function' ? createDesignerReactView(View) : View, {...props, eventIds: definition.eventIds, behavior: definition.behavior},
        );
        release = ComponentUtil.captureRelease(props.container);
        signal.addEventListener('abort', release, {once: true});
        const instance = await rendering;
        if (!instance && !signal.aborted) throw new Error('The React view did not expose its component instance.');
        return signal.aborted ? null : instance;
    } catch (error) {
        if (signal.aborted) return null;
        if (release) {
            signal.removeEventListener('abort', release);
            release();
        }
        throw error;
    }
}
