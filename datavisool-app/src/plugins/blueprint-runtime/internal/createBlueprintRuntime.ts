/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {BlueprintRuntimeService, BlueprintRuntimeSession} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import {DesignerMode} from '@datavisool/sdk/types';
import BPExecutor from './core/BPExecutor.ts';
import BluePrintManager from './manager/BluePrintManager.ts';
import {BlueprintNodeRegistry} from './node/BlueprintNodeRegistry.ts';
import {startBlueprintEffects} from './util/startBlueprintEffects.ts';

export function createBlueprintRuntime() {
    const nodes = new BlueprintNodeRegistry();
    const sessions = new Set<BlueprintRuntimeSession>();
    let active = true;
    const runtime: BlueprintRuntimeService = {
        prepareNodes: () => nodes.prepare(),
        createScene(host) {
            if (!active) throw Object.assign(new Error('Blueprint runtime is stopped.'), {name: 'AbortError'});
            const graph = new BluePrintManager();
            let disposed = false;
            let generation = 0;
            let mode = DesignerMode.EDIT;
            let stopEffects: (() => void) | undefined;
            const captureCurrent = () => {
                const currentGeneration = generation;
                return () => !disposed && currentGeneration === generation;
            };
            const executor = new BPExecutor(graph, host, () => {
                const isCurrent = captureCurrent();
                return () => isCurrent() && host.isEffectActive();
            });
            const stop = () => {
                const cleanup = stopEffects;
                stopEffects = undefined;
                cleanup?.();
            };
            const session: BlueprintRuntimeSession = {
                executor,
                load(data, nextMode) {
                    if (disposed) return;
                    generation++;
                    stop();
                    mode = nextMode;
                    const pages = Array.isArray(data) ? data : data ? [data] : [];
                    graph.init(pages, mode, nodes.createRuntimeController);
                },
                getData: () => graph.getData(),
                replacePages(pages) {
                    if (disposed) return;
                    generation++;
                    graph.replacePages(pages);
                },
                start() {
                    if (disposed || mode === DesignerMode.EDIT || !host.isActive()) return;
                    stop();
                    stopEffects = startBlueprintEffects(host, graph, executor, captureCurrent());
                },
                stop,
                dispose() {
                    if (disposed) return;
                    disposed = true;
                    sessions.delete(session);
                    try { stop(); } finally { graph.destroy(); }
                },
            };
            sessions.add(session);
            return session;
        },
    };
    return {
        runtime,
        register: nodes.register.bind(nodes),
        dispose() {
            active = false;
            const errors: unknown[] = [];
            for (const session of sessions) {
                try { session.dispose(); } catch (error) { errors.push(error); }
            }
            try { nodes.dispose(); } catch (error) { errors.push(error); }
            if (errors.length) throw new AggregateError(errors, 'Failed to dispose blueprint runtime.');
        },
    };
}
