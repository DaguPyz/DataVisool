/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import React, {Component} from 'react';
import './ThemeItem.less';
import {IconX} from "@datavisool/icons";
import {IThemeItem, ThemeColors} from "@datavisool/sdk/types";
import {DataVisoolUIContext} from '@datavisool/ui/basic';
import {getBuiltInThemeName} from '../themePresetName.ts';
import ColorPreviewItem from "./ColorPreviewItem.tsx";


interface ThemeItemProps extends ThemeColors {
    //用于标识。 该主题是否被选中被选中的主题边框颜色与其他主题不同。
    selected?: boolean;
    name?: string;
    colors: ThemeColors;
    id?: string;
    itemStyle?: React.CSSProperties;
    showOperator?: boolean;
    onDel?: (id: string) => void;
    onSelected?: (data: IThemeItem) => void;
}

class ThemeItem extends Component<ThemeItemProps> {
    static contextType = DataVisoolUIContext;
    declare context: React.ContextType<typeof DataVisoolUIContext>;

    onSelected = () => {
        const {onSelected, id = '', name = '', colors} = this.props;
        onSelected && onSelected({id, name, colors});
    }

    render() {
        const {colors, selected = false, itemStyle, name, id, showOperator = false, onDel} = this.props;
        const translate = this.context.translate;
        const selectedLabel = translate?.('已选') ?? '已选';
        const builtInName = getBuiltInThemeName({id, name});
        const displayName = builtInName ? translate?.(builtInName) ?? builtInName : name;
        const deleteLabelSource = translate?.('删除主题「{name}」') ?? '删除主题「{name}」';
        const deleteLabel = deleteLabelSource.replace('{name}', displayName || '');
        return (
            <div id={id} className={`datavisool-theme-item ${selected ? 'datavisool-theme-item-active' : ''}`} style={itemStyle}
                 role="button" tabIndex={0} aria-pressed={selected}
                 onKeyDown={(event) => {
                     if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                         event.preventDefault();
                         this.onSelected();
                     }
                 }} onClick={this.onSelected}>
                <div className={'datavisool-theme-item-header'}>
                    <div className={'datavisool-theme-item-title'}>{displayName}</div>
                    {selected && <span className="datavisool-theme-item-selected-badge">{selectedLabel}</span>}
                    {showOperator && <div className={'datavisool-theme-item-operators'}>
                        <button type="button" className={'operator-item'} aria-label={deleteLabel} onClick={(event) => {
                            event.stopPropagation();
                            onDel && onDel(id || '')
                        }}>
                            <IconX size={16}/>
                        </button>
                    </div>}
                </div>
                <div className={'datavisool-theme-item-body'}>
                    {
                        Object.keys(this.props.colors).map((key, index) => {
                            return <ColorPreviewItem key={index} color={(colors[key as keyof ThemeColors]) || ''}/>
                        })
                    }
                </div>
            </div>
        );
    }
}

export default ThemeItem;
