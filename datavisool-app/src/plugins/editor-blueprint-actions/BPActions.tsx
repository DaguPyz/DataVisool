/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {EditorBlueprintActionsProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import './BPActions.less';
import {IconReturn, IconSettings} from '@datavisool/icons';

export default function BPActions({onReturn, canOpenConfig, configVisible, onToggleConfig}: EditorBlueprintActionsProps) {
    const uiTranslate = useDataVisoolUITranslate();
    return (
        <div className={'bp-header-menu'}>
            <span className="bp-header-action">
                <button type="button"
                        className="bp-header-config-toggle"
                        aria-label={uiTranslate("节点配置")}
                        aria-describedby="bp-header-config-tooltip"
                        aria-expanded={configVisible}
                        disabled={!canOpenConfig}
                        onClick={onToggleConfig}>
                    <IconSettings size={18} aria-hidden="true"/>
                </button>
                <span id="bp-header-config-tooltip" className="bp-header-tooltip" role="tooltip">
                    {canOpenConfig ? uiTranslate("节点配置") : uiTranslate("节点配置（双击节点打开）")}
                </span>
            </span>
            <span className="bp-header-action">
                <button type="button" className="bp-header-return" aria-label={uiTranslate("返回编辑器")}
                        aria-describedby="bp-header-return-tooltip" onClick={onReturn}>
                    <IconReturn size={18} aria-hidden="true"/>
                </button>
                <span id="bp-header-return-tooltip" className="bp-header-tooltip" role="tooltip">{uiTranslate("返回编辑器")}</span>
            </span>
        </div>
    );
}
