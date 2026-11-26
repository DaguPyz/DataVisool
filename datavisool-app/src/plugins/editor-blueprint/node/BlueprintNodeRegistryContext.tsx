/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode} from 'react';
import type {DesignerBlueprintNodeRegistry} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

const BlueprintNodeRegistryContext = createContext<{readonly registry: DesignerBlueprintNodeRegistry} | null>(null);

export function BlueprintNodeRegistryProvider({registry, children}: {registry: DesignerBlueprintNodeRegistry; children: ReactNode}) {
    const subscribe = useCallback((listener: () => void) => registry.subscribe?.(listener) ?? (() => {}), [registry]);
    const read = useCallback(() => registry.subscribe ? registry.list() : undefined, [registry]);
    const definitions = useSyncExternalStore(subscribe, read, read);
    const value = useMemo(() => ({registry, definitions}), [registry, definitions]);
    return <BlueprintNodeRegistryContext.Provider value={value}>{children}</BlueprintNodeRegistryContext.Provider>;
}

export function useBlueprintNodeRegistry(): DesignerBlueprintNodeRegistry {
    const value = useContext(BlueprintNodeRegistryContext);
    if (!value)
        throw new Error('Blueprint node registry is unavailable outside the editor-blueprint overlay');
    return value.registry;
}

export function useBlueprintFunctionNodes() {
    return useBlueprintNodeRegistry().list()
        .flatMap(({type, editor}) => editor ? [{type, ...editor}] : [])
        .sort((first, second) => first.order - second.order);
}
