/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {useEffect, useRef, useState} from 'react';
import {Menu, type MenuItemType} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {LocalizedText} from '@datavisool/ui/basic';
import type {NavigationMenuEntry, NavigationProps} from '@datavisool/sdk/plugin/contracts/navigation';
import './NavigationMenu.less';

interface NavigationMenuProps extends NavigationProps {
    readonly entries: readonly NavigationMenuEntry[];
    readonly currentPage?: string;
    readonly locationKey?: string;
    readonly navigate: (pageKey: string, locationKey: string | undefined) => Promise<void>;
    readonly canNavigate: () => boolean;
}

const menuItemKey = (pageKey: string) => `page:${pageKey}`;

function buildMenu(entries: readonly NavigationMenuEntry[], tx: (text: string) => string) {
    const topLevel: Array<{order: number; item: MenuItemType}> = [];
    const childrenByGroup = new Map<string, MenuItemType[]>();
    const parentByPageKey = new Map<string, string>();

    for (const {pageKey, label, order, icon, group} of [...entries].sort((left, right) => left.order - right.order)) {
        const item = {key: menuItemKey(pageKey), label: tx(label), icon, className: 'datavisool-menu-node'};
        if (!group) {
            topLevel.push({order, item});
            continue;
        }
        const groupKey = `group:${group.key}`;
        let children = childrenByGroup.get(groupKey);
        if (!children) {
            children = [];
            childrenByGroup.set(groupKey, children);
            topLevel.push({order: group.order, item: {key: groupKey, label: tx(group.label), icon: group.icon, children}});
        }
        children.push(item);
        parentByPageKey.set(pageKey, groupKey);
    }

    return {items: topLevel.sort((left, right) => left.order - right.order).map(({item}) => item), parentByPageKey};
}

export default function NavigationMenu({entries, currentPage, locationKey, navigate, canNavigate, runTransition}: NavigationMenuProps) {
    const globalMessage = getContext().get(globalMessageKey);
    const tx = useDataVisoolUITranslate();
    const {items, parentByPageKey} = buildMenu(entries, tx);
    const entriesByKey = new Map(entries.map(entry => [menuItemKey(entry.pageKey), entry]));
    const pending = useRef<symbol>();
    const [pendingPage, setPendingPage] = useState<string>();
    const selectedPage = [pendingPage, currentPage].find(key => key !== undefined && entriesByKey.has(menuItemKey(key)));
    const parent = selectedPage ? parentByPageKey.get(selectedPage) : undefined;
    const [openKeys, setOpenKeys] = useState<string[]>(() => parent ? [parent] : []);

    useEffect(() => setOpenKeys(parent ? [parent] : []), [parent, selectedPage]);
    useEffect(() => {
        setPendingPage(undefined);
        return () => { pending.current = undefined; };
    }, [locationKey]);

    const selectPage = async (key: string) => {
        const entry = entriesByKey.get(key);
        if (!canNavigate() || !entry || entry.pageKey === currentPage) return;
        const request = Symbol();
        pending.current = request;
        setPendingPage(entry.pageKey);
        const go = async () => {
            if (pending.current === request) await navigate(entry.pageKey, locationKey);
        };
        try {
            if (runTransition) await runTransition(go);
            else await go();
        } catch (error) {
            if (pending.current === request) {
                console.error('Menu navigation failed.', error);
                globalMessage.error(<LocalizedText source="无法打开页面"/>);
            }
        } finally {
            if (pending.current === request) {
                pending.current = undefined;
                setPendingPage(undefined);
            }
        }
    };

    return (
        <div className="home-navigation">
            <Menu onClick={({key}) => void selectPage(key)}
                  className="home-primary-menu"
                  selectedKeys={selectedPage ? [menuItemKey(selectedPage)] : []}
                  openKeys={openKeys}
                  onOpenChange={keys => setOpenKeys(keys.slice(-1) as string[])}
                  mode="inline"
                  items={items}/>
        </div>
    );
}
