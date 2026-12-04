/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ConfigPanelProps, DesignerFontOption} from '@datavisool/sdk/host';
import type {ComponentBaseProps} from '@datavisool/sdk/types';
import {DatavisoolGUI, type Control} from '@datavisool/ui';

export function createStylePanel(buildSchema: (
    config: Readonly<ComponentBaseProps>, fontOptions: readonly DesignerFontOption[],
) => Control | Control[]) {
    return function StylePanel({controller, fontOptions = []}: ConfigPanelProps) {
        return (
            <div style={{padding: 10}}>
                <DatavisoolGUI
                    syncFieldValues
                    schema={buildSchema(controller.getConfig() ?? {}, fontOptions)}
                    onFieldChange={({dataFragment}) => controller.update(dataFragment)}
                />
            </div>
        );
    };
}
