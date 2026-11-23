/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {ConfigPanelProps} from '@datavisool/sdk/host';
import './AnimationConfig.less';

export default function AnimationConfigImpl(_props: ConfigPanelProps) {
    const uiTranslate = useDataVisoolUITranslate();
    return <div className="datavisool-animation-config">{uiTranslate("动画设置")}</div>;
}
