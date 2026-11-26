/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {EditorBlueprintPageTitleProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import './BPPageTitle.less';

export default function BPPageTitle({pageName}: EditorBlueprintPageTitleProps) {
    const uiTranslate = useDataVisoolUITranslate();
    return <div className="bp-header-identity">
        <div className="bp-header-title">{uiTranslate('蓝图编辑器')}</div>
        {pageName && <div className="bp-header-page-name" title={pageName}>{pageName}</div>}
    </div>;
}
