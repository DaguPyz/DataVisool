/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useLayoutEffect, useRef, useState} from 'react';
import {IconPanels, IconCards, IconX, IconBraces, IconSearch, IconToolbox} from '@datavisool/icons';
import {observer} from 'mobx-react';
import {Input} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {EditorBlueprintLibraryProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import './BPLeft.less';

const categories = {
    layer: {label: '图层节点', Icon: IconPanels},
    logical: {label: '功能节点', Icon: IconToolbox},
    global: {label: '全局变量', Icon: IconBraces},
};
type Category = keyof typeof categories;
const categoryOrder: readonly Category[] = ['layer', 'logical', 'global'];

const referenceNodes = {
    layer: {type: 'BPLayerNode', Icon: IconCards},
    global: {type: 'BPGlobalVariableNode', Icon: IconBraces},
};

const BPLeft = observer(({
    open, visible, dragging, onOpen, onClose, onDragChange,
    readLayerNodes, readVariableNodes, functionNodes, canDropAt, dropNode,
}: EditorBlueprintLibraryProps) => {
    const uiTranslate = useDataVisoolUITranslate();
    const [category, setCategory] = useState<Category>('layer');
    const [search, setSearch] = useState('');
    const panelRef = useRef<HTMLDivElement>(null);
    const stopDrag = useRef<() => void>();

    useLayoutEffect(() => () => stopDrag.current?.(), []);
    useLayoutEffect(() => {
        if (panelRef.current) panelRef.current.inert = !visible;
    }, [visible]);

    const startDragging = (type: string, name: string, sourceId: string | undefined, startEvent: MouseEvent) => {
        stopDrag.current?.();
        const {body} = document;
        const {cursor, userSelect} = body.style;
        const ghost = document.createElement('div');
        ghost.className = 'bp-node-library-drag-preview';
        ghost.textContent = name;

        const move = (event: MouseEvent) => {
            ghost.style.left = `${event.clientX + 12}px`;
            ghost.style.top = `${event.clientY + 12}px`;
            body.style.cursor = canDropAt({x: event.clientX, y: event.clientY}) ? 'grabbing' : 'not-allowed';
        };
        const finish = (event: MouseEvent) => {
            try {
                dropNode(type, sourceId, {x: event.clientX, y: event.clientY});
            } finally {
                release();
            }
        };
        const release = () => {
            if (stopDrag.current !== release) return;
            stopDrag.current = undefined;
            window.removeEventListener('mousemove', move, true);
            window.removeEventListener('mouseup', finish, true);
            ghost.remove();
            body.style.cursor = cursor;
            body.style.userSelect = userSelect;
            onDragChange(false);
        };

        stopDrag.current = release;
        body.appendChild(ghost);
        body.style.userSelect = 'none';
        onDragChange(true);
        window.addEventListener('mousemove', move, true);
        window.addEventListener('mouseup', finish, true);
        move(startEvent);
    };

    const nodes = category === 'logical'
        ? functionNodes.map(({type, name, icon, libraryIcon}) => (
            {id: undefined, type, name, used: false, Icon: libraryIcon ?? icon}
        ))
        : (category === 'layer' ? readLayerNodes() : readVariableNodes()).map(node => ({...node, ...referenceNodes[category]}));

    return <div className={`bp-left${open ? '' : ' bp-left--closed'}`} data-bp-ui>
        <div className="bp-node-sort-list">
            {categoryOrder.map(key => {
                const {label, Icon} = categories[key];
                const text = uiTranslate(label);
                const active = category === key;
                return <button type="button"
                               className={`bp-left-item${active ? ' bp-left-item-active' : ''}`}
                               key={key} disabled={dragging} aria-label={text} title={text}
                               aria-pressed={active} aria-expanded={active && visible}
                               onClick={() => {
                                   if (active && visible) onClose();
                                   else { setCategory(key); onOpen(); }
                               }}>
                    <span className="bp-item-icon"><Icon/></span>
                    <span className="bp-item-label">{text}</span>
                </button>;
            })}
        </div>
        <div className="bp-node-list" ref={panelRef} aria-hidden={!visible}>
            <div className="bp-node-list-header">
                <div className="bp-node-list-heading">
                    <span>{uiTranslate(categories[category].label)}</span>
                    <button type="button" className="bp-node-list-close"
                            aria-label={uiTranslate('关闭节点库')} title={uiTranslate('关闭节点库')}
                            disabled={dragging} onClick={onClose}>
                        <IconX size={16} aria-hidden="true"/>
                    </button>
                </div>
                <div className="bp-node-list-search">
                    <Input placeholder={uiTranslate('搜索节点')} value={search} prefix={<IconSearch size={16}/>}
                           allowClear onChange={setSearch}/>
                </div>
            </div>
            <div className="bp-node-list-body">
                <div className="bp-node-list-container" id="bp-node-draggable" style={{overflow: 'auto'}}>
                    {nodes.filter(({name}) => !search || name?.includes(search)).map(({id, type, name, used, Icon}) => {
                        return <div className={`bp-node-list-item bp-drag-node${used ? ' bp-node-list-item-used' : ''}`}
                                    data-id={id} data-type={type} key={id ?? type}
                                    onMouseDown={event => {
                                        if (used || event.button !== 0) return;
                                        event.preventDefault();
                                        event.stopPropagation();
                                        startDragging(type, name ?? uiTranslate(categories[category].label), id, event.nativeEvent);
                                    }}>
                            <div className="bpn-li-icon"><Icon/></div>
                            <div className="bpn-li-label">{name}</div>
                        </div>;
                    })}
                </div>
            </div>
        </div>
    </div>;
});

export default BPLeft;
