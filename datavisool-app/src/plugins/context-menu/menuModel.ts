/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ContextMenuAction, ContextMenuEntry, ContextMenuItems} from '@datavisool/sdk/plugin/contracts/contextMenu';

type Submenu<T> = Extract<ContextMenuEntry<T>, {type: 'submenu'}>;
export type ResolvedAction<T> = ContextMenuAction<T> & {readonly disabled: boolean};
export type ResolvedMenuEntry<T> = ResolvedAction<T>
    | {readonly id: string; readonly type: 'separator'}
    | {readonly id: string; readonly type: 'group'; readonly label?: string; readonly items: readonly ResolvedMenuEntry<T>[]}
    | (Omit<Submenu<T>, 'disabled' | 'items'> & {readonly disabled: boolean; readonly items: readonly ResolvedMenuEntry<T>[]});

function evaluate<T>(condition: boolean | ((context: T) => boolean) | undefined, context: T, fallback: boolean) {
    return typeof condition === 'function' ? condition(context) : condition ?? fallback;
}

export function resolveMenu<T>(config: ContextMenuItems<T>, context: T): ResolvedMenuEntry<T>[] {
    const result: ResolvedMenuEntry<T>[] = [];
    for (const entry of typeof config === 'function' ? config(context) : config) {
        if (!evaluate(entry.visible, context, true)) continue;
        if (entry.type === 'separator') {
            if (result.length && result.at(-1)?.type !== 'separator') result.push(entry);
        } else if (entry.type === 'group' || entry.type === 'submenu') {
            const items = resolveMenu(entry.items, context);
            if (items.length) {
                if (entry.type === 'group') result.push({...entry, items});
                else result.push({...entry, items, disabled: evaluate(entry.disabled, context, false)});
            }
        } else {
            result.push({...entry, disabled: evaluate(entry.disabled, context, false)});
        }
    }
    if (result.at(-1)?.type === 'separator') result.pop();
    return result;
}

export function findMenuAction<T>(menu: readonly ResolvedMenuEntry<T>[], path: readonly string[]): ResolvedAction<T> | undefined {
    const item = menu.find(entry => entry.id === path[0]);
    if (!item || item.type === 'separator') return;
    if (item.type === 'group' || item.type === 'submenu') {
        if (item.type === 'submenu' && item.disabled) return;
        return findMenuAction(item.items, path.slice(1));
    }
    return path.length === 1 && !item.disabled ? item : undefined;
}
