/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {ComponentType, MouseEvent} from 'react';
import type {MenuInfo} from "@datavisool/sdk/core";
import type {InspectorStore} from "./InspectorStore.ts";
import {observer} from "mobx-react";
import {Info} from "@icon-park/react";
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {IIconProps} from "@icon-park/react/lib/runtime";
import useToolbarMagnification from "@/shared/components/toolbar/useToolbarMagnification.ts";

const MenuList = observer(({store}: {store: InspectorStore}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const toolbarRef = useToolbarMagnification('y', '.menu-item');

    const menuChange = (e: MouseEvent<HTMLButtonElement>) => {
        store.setActiveMenu((e.currentTarget as HTMLElement).id);
        store.setContentVisible(true);
    }

    const buildMenuList = () => {
        const {menus, activeMenu, panelOpen} = store;
        if (menus.length === 0)
            return <div
                style={{
                    writingMode: 'vertical-rl',
                    color: '#A0A0B2',
                    letterSpacing: '4px',
                    padding: 12,
                    fontSize: 12,
                    lineHeight: '16px',
                    fontFamily: 'Inter, Helvetica Neue, Roboto, sans-serif'
                }}><Info theme={"filled"} style={{fontSize: 16, marginBottom: 8, color: '#A0A0B2'}}/>{uiTranslate('双击组件激活...')}
            </div>
        return menus.map((item: MenuInfo) => {
            const Icon = item.icon as ComponentType<IIconProps>;
            const expanded = panelOpen && activeMenu === item.key;
            return (
                <button type="button" className={`menu-item ${expanded ? "menu-item-active" : ""}`} key={item.key}
                     ref={(element) => store.setMenuTriggerRef(item.key, element)}
                     id={item.key} aria-label={uiTranslate(item.name)} aria-expanded={expanded}
                     aria-controls="datavisool-config-panel" title={uiTranslate(item.name)} onClick={menuChange}>
                    <div className={'item-icon'}>
                        {Icon && <Icon theme="outline" size="18" />}
                    </div>
                    <div className={'item-content'}>{uiTranslate(item.name)}</div>
                </button>
            );
        });
    }

    return (
        <div ref={toolbarRef} className={'datavisool-config-menu'} data-toolbar-magnification="">
            <div className={'menu-list'}>
                {buildMenuList()}
            </div>
        </div>
    );
});

export default MenuList;
