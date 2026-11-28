/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {BaseLayer} from './BaseLayer.tsx';
import {IconPencil, IconLock, IconEyeOff, IconEye, IconUnlock} from "@datavisool/icons";

class LayerItem extends BaseLayer {

    render() {
        const {name = '', lock = false, hide = false, selected = false, effectiveHide = hide, effectiveLock = lock} = this.props;
        const {inputMode, draftName} = this.state;
        return (
            <div data-id={this.props.compId} title={name} className={`layer-item ${selected ? "layer-selected" :
                effectiveHide ? "layer-hide" : effectiveLock ? "layer-lock" : ""}`} onClick={this.onSelected}
                 role="button" tabIndex={0} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.onSelected(e); } }}
                 onDoubleClick={this.openInput} ref={ref => this.props.compId && this.props.onRegisterRow?.(this.props.compId, ref)}>
                <div className={'layer-main'}>
                    <div
                        className={'layer-drag-handle'}
                        title={this.translateUi('拖拽调整顺序')}
                        onMouseDown={(event) => this.props.onDragHandleMouseDown?.(this.props.compId!, event)}
                    >
                        ⋮⋮
                    </div>
                    <div className={'layer-name'}>
                        {inputMode ? <input type="text" value={draftName} autoFocus={true} onChange={this.changeLayerName}
                                            ref={ref => ref?.select()}
                                            onKeyDown={(e) => {
                                                if (e.code === "Enter")
                                                    this.closeInput();
                                            }}
                                            onBlur={this.closeInput}/> : name}
                    </div>
                </div>
                <div className={'layer-operators'}>
                    <div className={'layer-operator'} onClick={this.openInput}>
                        <IconPencil size={14}/>
                    </div>
                    <div className={'layer-operator'} onClick={this.toggleHide}>
                        {hide ? <IconEyeOff size={14}/> : <IconEye size={14}/>}
                    </div>
                    <div className={'layer-operator'} onClick={this.toggleLock}>
                        {lock ? <IconLock size={14}/> : <IconUnlock size={14}/>}
                    </div>
                </div>
            </div>
        );
    }
}

export default LayerItem;
