/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useEffect, useRef, useState} from 'react';
import type {DesignerLayerRendererProps} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import GroupLayerController from './GroupLayerController.ts';

export default function GroupLayer({children, hidden, mode, mount}: DesignerLayerRendererProps) {
    const container = useRef<HTMLDivElement>(null);
    const click = useRef<() => void>();
    const latestHidden = useRef(hidden);
    latestHidden.current = hidden;
    const [visible, setVisible] = useState(true);

    useEffect(() => {
        if (!container.current) return;
        const element = container.current;
        const controller = new GroupLayerController();
        return mount(controller, async ({config, emit, signal}) => {
            await controller.createGroupLayerInstance(element, config, {
                updateVisible: setVisible,
                setClickHandler: handler => { click.current = handler; },
            }, emit, mode);
            if (signal.aborted) return;
            controller.setVisible(!latestHidden.current);
            controller.updateFilter(config.filter ?? {});
        });
    }, [mode, mount]);

    return visible && <div className="component-group" ref={container} onClick={() => click.current?.()}
        style={{position: 'absolute'}}>{children}</div>;
}
