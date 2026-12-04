/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useContext} from 'react';
import {observer} from 'mobx-react';
import type {FilterConfigProps} from '@datavisool/sdk/host';
import type {IFilterConfigType} from '@datavisool/sdk/types';
import FilterControls from '@/comps/common-component/filter-config/FilterControls.tsx';
import filterConfigVisual from '@/comps/common-component/filter-config/assets/filter-config-visual.webp';
import {InspectorDomainContext} from '../InspectorDomainContext.ts';
import './FilterConfig.less';

const defaultConfig: Required<IFilterConfigType> = {enable: false, blur: 0, brightness: 1, contrast: 1, opacity: 1, saturate: 1, hueRotate: 0};
const normalize = (value?: IFilterConfigType): Required<IFilterConfigType> => ({...defaultConfig, ...(value ?? {})});

export default observer(function FilterConfigImpl(props: FilterConfigProps) {
    const context = useContext(InspectorDomainContext);
    const facade = props.controller as (typeof props.controller & {isCurrent?: () => boolean}) | undefined;
    if (!context || !facade?.isCurrent?.() || !context.domain.isActive()) return null;
    const config = normalize(facade.getConfig()?.filter);
    const onChange = (next: IFilterConfigType) => {
        if (!context.canEdit() || !facade.isCurrent?.()) return;
        context.domain.applyFilter(context.target.id, {...normalize(facade.getConfig()?.filter), ...next});
    };
    return <div className="filter-config"><FilterControls variant="component" config={config} previewImage={filterConfigVisual} onChange={onChange}/></div>;
});
