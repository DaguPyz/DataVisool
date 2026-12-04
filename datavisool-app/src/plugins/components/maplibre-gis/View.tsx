/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState} from 'react';
import type {DesignerReactController, DesignerReactMountProps} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import MapLibreGisComponent, {type MapLibreGisComponentProps, type MapLibreGisComponentRef} from './MapLibreGisComponent.tsx';
import {createMapLibreGisInstance} from './runtime/createMapLibreGisInstance.ts';

export default forwardRef<DesignerReactController, DesignerReactMountProps>(function View(mount, ref) {
    const mapView = useRef<MapLibreGisComponentRef>(null);
    const [instance] = useState(() => createMapLibreGisInstance(mount, () => mapView.current));

    useImperativeHandle(ref, () => instance, [instance]);
    useLayoutEffect(() => () => instance.destroy(), [instance]);

    return <MapLibreGisComponent {...mount.config as MapLibreGisComponentProps} ref={mapView}/>;
});
