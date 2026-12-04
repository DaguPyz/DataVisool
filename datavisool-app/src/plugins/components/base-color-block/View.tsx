/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';

import type {DesignerReactViewProps} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

export default function View({config, emit}: DesignerReactViewProps) {
    return <div style={{height: '100%', display: 'flex', ...config.style}} onClick={() => emit('click')}/>;
}

export const CanvasView = createDesignerReactView(View);
