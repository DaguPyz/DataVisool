/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';

import type {CSSProperties} from 'react';
import type {DesignerReactViewProps} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import './View.less';

export default function View({config, emit}: DesignerReactViewProps) {
    const {content, ...style} = config.style ?? {};
    const variables: Record<`--${string}`, string | number> = {};
    for (const [key, value] of Object.entries(style)) {
        if (typeof value === 'string' || typeof value === 'number') variables[`--${key}`] = value;
    }
    return (
        <div className="base-button-component" style={variables as CSSProperties} onClick={() => emit('click')}>
            <button>{content}</button>
        </div>
    );
}

export const CanvasView = createDesignerReactView(View);
