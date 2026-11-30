/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
export const relationLabels = {required: '必需', optional: '可选', deferred: '启动后可选'} as const;
export const relationKinds = Object.keys(relationLabels) as (keyof typeof relationLabels)[];

export interface DocPluginDependency {
    service: string;
    kind: keyof typeof relationLabels;
    provider?: string;
}

export interface DocPlugin {
    id: string;
    name: string;
    version: string;
    provides: {id: string; description?: string}[];
    dependencies: DocPluginDependency[];
    docPath?: string;
}

interface Relation {
    from: string;
    to: string;
    services: DocPluginDependency[];
}

interface Entry {
    plugin: DocPlugin;
    dependents: Relation[];
    dependencies: Relation[];
}

/** Each consumer–provider pair has one relation shared by both lookup directions. */
export function indexPluginRelations(plugins: DocPlugin[]) {
    const index = new Map<string, Entry>(plugins.map(plugin => [plugin.id, {plugin, dependents: [], dependencies: []}]));
    for (const entry of index.values()) {
        const providers = new Map<string, Relation>();
        for (const dependency of entry.plugin.dependencies) {
            const provider = dependency.provider && index.get(dependency.provider);
            if (!provider) continue;
            let relation = providers.get(provider.plugin.id);
            if (!relation) {
                relation = {from: entry.plugin.id, to: provider.plugin.id, services: []};
                providers.set(relation.to, relation);
                entry.dependencies.push(relation);
                provider.dependents.push(relation);
            }
            relation.services.push(dependency);
        }
    }
    for (const entry of index.values()) {
        entry.dependents.sort((a, b) => relationKinds.indexOf(a.services[0].kind) - relationKinds.indexOf(b.services[0].kind));
    }
    return index;
}

export interface GraphNode {
    key: string;
    entry: Entry;
    services: DocPluginDependency[];
    cycle: boolean;
    children: GraphNode[];
}

export interface GraphEdge {
    parent: GraphNode;
    child: GraphNode;
    side: Side;
    relation: Relation;
}

export type Side = 'dependents' | 'dependencies';

/** Each occurrence belongs to a path. Only the current path matters when detecting a cycle. */
export function visiblePluginGraph(index: Map<string, Entry>, rootId: string, limits: Record<Side, number>,
                                   expanded: ReadonlySet<string>) {
    const root: GraphNode = {key: 'root', entry: index.get(rootId)!, services: [], cycle: false, children: []};
    const edges: GraphEdge[] = [];
    const path = new Set([rootId]);
    function branch(parent: GraphNode, side: Side, relation: Relation): GraphNode {
        const id = side === 'dependents' ? relation.from : relation.to;
        const key = (parent === root ? side : parent.key) + '/' + encodeURIComponent(id);
        const node: GraphNode = {
            key, entry: index.get(id)!, services: relation.services, cycle: path.has(id), children: [],
        };
        edges.push({parent, child: node, side, relation});
        if (!node.cycle && expanded.has(key)) {
            path.add(id);
            node.children = node.entry[side].map(next => branch(node, side, next));
            path.delete(id);
        }
        return node;
    }
    const dependents = root.entry.dependents.slice(0, limits.dependents).map(relation => branch(root, 'dependents', relation));
    const dependencies = root.entry.dependencies.slice(0, limits.dependencies).map(relation => branch(root, 'dependencies', relation));
    return {root, dependents, dependencies, edges};
}
