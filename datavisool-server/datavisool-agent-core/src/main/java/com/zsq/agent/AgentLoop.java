// Adapted from OpenAI Codex session/turn.rs and tools/parallel.rs. Apache-2.0, see META-INF/codex.
package com.zsq.agent;

import java.util.*;
import java.util.concurrent.CompletableFuture;

/** A segment ends at a durable wait, interruption, or final reply. The caller owns the lease. */
public final class AgentLoop<C,R> {
    public enum State { RUNNING, WAITING, PAUSED, CANCELLED, COMPLETED }
    public enum Access { PARALLEL_READ, SERIAL, BARRIER, DENIED }
    public interface Model<C> {
        /** Append the streamed response to history, then return its tool requests in model order. */
        List<C> sample(int round);
    }
    public interface Tools<C,R> {
        Access access(C call);
        void reserve(List<C> group);
        R execute(C call);
        R denied(C call);
        /** Append result by call ID. Return true for pending approval, input or external execution. */
        boolean accept(C call, R result);
        void defer(List<C> remaining);
    }
    public interface Store {
        State state();
        boolean drainInput();
        void checkpoint();
        void waiting();
        /** Verify outstanding actions and business conditions. On failure append corrective input. */
        boolean complete();
        default void event(String name, int round) {}
    }

    private final Model<C> model;
    private final Tools<C,R> tools;
    private final Store store;
    public AgentLoop(Model<C> model, Tools<C,R> tools, Store store) {
        this.model = model;
        this.tools = tools;
        this.store = store;
    }
    public State runTurn() {
        store.event("started", 0);
        for (int round = 1; ; round++) {
            State state = store.state();
            if (state != State.RUNNING) return state;
            store.drainInput();
            store.event("sampling", round);
            var calls = List.copyOf(model.sample(round));
            state = store.state();
            if (state != State.RUNNING) return state;
            if (calls.isEmpty()) {
                store.checkpoint();
                if (store.drainInput()) continue;
                if (store.complete()) { store.event("completed", round); return State.COMPLETED; }
                continue;
            }
            // Save the intent before any side effect. A missing receipt is not permission to replay.
            store.checkpoint();
            int start = 0;
            boolean waiting = false;
            while (start < calls.size()) {
                state = store.state();
                if (state != State.RUNNING || store.drainInput()) break;
                var access = tools.access(calls.get(start));
                int end = start + 1;
                if (access == Access.PARALLEL_READ)
                    while (end < calls.size() && end - start < 8 && tools.access(calls.get(end)) == access) end++;
                var group = calls.subList(start, end);
                store.event("tools.started", round);
                tools.reserve(group);
                var tasks = new ArrayList<CompletableFuture<R>>();
                for (C call : group) {
                    tasks.add(switch (access) {
                        case DENIED -> CompletableFuture.completedFuture(tools.denied(call));
                        case PARALLEL_READ -> CompletableFuture.supplyAsync(() -> tools.execute(call));
                        default -> CompletableFuture.completedFuture(tools.execute(call));
                    });
                }
                CompletableFuture.allOf(tasks.toArray(CompletableFuture[]::new)).join();
                for (int i = 0; i < group.size(); i++) {
                    if (store.state() == State.CANCELLED) return State.CANCELLED;
                    waiting |= tools.accept(group.get(i), tasks.get(i).join());
                    store.checkpoint();
                }
                store.event("tools.completed", round);
                start = end;
                if (waiting || access == Access.BARRIER) break;
            }
            if (start < calls.size()) tools.defer(calls.subList(start, calls.size()));
            store.checkpoint();
            if (waiting) {
                store.waiting();
                store.event("waiting", round);
                return State.WAITING;
            }
        }
    }
}
