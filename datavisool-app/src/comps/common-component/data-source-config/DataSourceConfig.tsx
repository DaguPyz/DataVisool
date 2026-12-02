/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense} from 'react';
import {dataSourcesKey, type DataSourceFormProps} from '@datavisool/sdk/plugin/contracts/dataSources';
import {getContext} from '@/visloom/index.ts';

export type DataSourceConfigProps = DataSourceFormProps;

export default function DataSourceConfig(props: DataSourceFormProps) {
    const Form = getContext().get(dataSourcesKey).ConfigForm;
    return <Suspense fallback={null}><Form {...props}/></Suspense>;
}
