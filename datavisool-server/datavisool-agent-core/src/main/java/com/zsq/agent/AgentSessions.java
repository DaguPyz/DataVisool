// Session branching and history replay adapted from Codex thread_manager.rs and session/turn.rs.
package com.zsq.agent;

import java.util.*;
import java.util.function.*;

/** Storage adapters return only turns visible to this actor. Checkpoints cover the prefix through a turn. */
public final class AgentSessions {
    private AgentSessions() {}
    public record Slice<T,I>(T turn, List<I> items) {
        public Slice { items = List.copyOf(items); }
    }

    /** Fork through the chosen assistant message. Later items in the same turn must not leak. */
    public static <T,I> List<Slice<T,I>> fork(List<T> turns, Function<T,List<I>> read, Predicate<I> target) {
        var history = new ArrayList<Slice<T,I>>();
        for (var turn : turns) {
            var items = read.apply(turn);
            for (int index=0; index<items.size(); index++) {
                if (target.test(items.get(index))) {
                    history.add(new Slice<>(turn,items.subList(0,index+1)));
                    return List.copyOf(history);
                }
            }
            history.add(new Slice<>(turn,items));
        }
        throw new IllegalArgumentException("Fork point not found");
    }
    public static <T> List<T> afterCheckpoint(List<T> turns, Predicate<T> checkpoint) {
        for (int index=0; index<turns.size(); index++)
            if (checkpoint.test(turns.get(index))) return List.copyOf(turns.subList(index+1,turns.size()));
        throw new IllegalArgumentException("Checkpoint outside session");
    }
}
