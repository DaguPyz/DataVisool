/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {Children} from "react";
import {BaseLayer} from './BaseLayer.tsx';
import {IconChevronDown, IconPencil, IconFolder, IconFolderOpen, IconLock, IconEyeOff, IconEye, IconChevronRight, IconUnlock} from "@datavisool/icons";

export default class LayerGroupItem extends BaseLayer {

    render() {
        const {children} = this.props;
        const {hide, lock, effectiveHide = hide, effectiveLock = lock, expanded, selected, name = ''} = this.props;
        const {inputMode, draftName} = this.state;
        const toggleExpanded = () => this.props.compId && this.props.onToggleExpanded?.(this.props.compId);
        return (
            <div className={'layer-group'} data-id={this.props.compId}>
                <div data-id={this.props.compId} title={name} className={`group-header ${selected ? "layer-selected" : effectiveHide
                    ? "layer-hide" : effectiveLock ? "layer-lock" : ""}`}
                     role="button" tabIndex={0} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.onSelected(e); } }}
                     onDoubleClick={this.openInput}
                     onClick={(e) => this.onSelected(e)}
                     ref={ref => this.props.compId && this.props.onRegisterRow?.(this.props.compId, ref)}>
                    <div className={'group-left'}>
                        <div
                            className={'layer-drag-handle'}
                            title={this.translateUi('拖拽调整顺序')}
                            onMouseDown={(event) => this.props.onDragHandleMouseDown?.(this.props.compId!, event)}
                        >
                            ⋮⋮
                        </div>
                        <div className={'group-toggle'} onClick={toggleExpanded}>
                            {expanded ? <IconChevronDown size={15}/> : <IconChevronRight size={15}/>}
                        </div>
                        <div className={'group-icon'} onClick={toggleExpanded}>
                            {expanded ? <IconFolderOpen size={14}/> : <IconFolder size={14}/>}
                        </div>
                        <div className={'group-name'}>{inputMode ?
                            <input type="text" value={draftName} autoFocus={true} onChange={this.changeLayerName}
                                   ref={ref => ref?.select()}
                                   onKeyDown={(e) => {
                                       if (e.code === "Enter")
                                           this.closeInput();
                                   }}
                                   onBlur={this.closeInput}/> : name}
                        </div>
                    </div>
                    <div className={'group-operators'}>
                        <div className={'group-operator'} onClick={this.openInput}>
                            <IconPencil size={14}/>
                        </div>
                        <div className={'group-operator'} onClick={this.toggleHide}>
                            {hide ? <IconEyeOff size={14}/> : <IconEye size={14}/>}
                        </div>
                        <div className={'group-operator'} onClick={this.toggleLock}>
                            {lock ? <IconLock size={14}/> : <IconUnlock size={14}/>}
                        </div>
                    </div>
                </div>
                {expanded && <div className={'group-content'}>
                    {Children.map(children, child => child && <div className={'layer-tree-branch'}>
                        {child}
                    </div>)}
                </div>}
            </div>
        );
    }
}
