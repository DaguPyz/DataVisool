// Adapted from OpenAI Codex context_manager/history.rs, compact.rs, compact_remote_v2.rs
// and utils/string/src/truncate.rs. Apache-2.0, see META-INF/codex.
package com.zsq.agent;

import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.Function;
import java.util.function.ToLongFunction;
import java.util.function.UnaryOperator;

/** The projection may be compacted, but never mutates the product history or snapshots live memory. */
public final class AgentContext<M> {
    public interface Storage {
        String userMemory(String user);
        String projectMemory(String project);
    }
    private final List<M> recorded = new ArrayList<>();
    private final List<M> messages = new ArrayList<>();
    private final UnaryOperator<M> forModel;
    public AgentContext(List<M> initial) { this(initial, UnaryOperator.identity()); }
    public AgentContext(List<M> initial, UnaryOperator<M> forModel) {
        this.forModel = forModel;
        if (initial != null) initial.forEach(this::add);
    }
    public void add(M message) {
        M visible = forModel.apply(message);
        recorded.add(message);
        messages.add(visible);
    }
    public List<M> messages() { return List.copyOf(messages); }
    public List<M> checkpoint() { return List.copyOf(recorded); }
    public void replace(List<M> replacement) {
        var visible = replacement.stream().map(forModel).toList();
        clear();
        recorded.addAll(replacement);
        messages.addAll(visible);
    }
    public void clear() { recorded.clear(); messages.clear(); }

    public static String memory(Storage store, String user, String project) {
        String personal = store.userMemory(user);
        String shared = project == null ? null : store.projectMemory(project);
        return (personal == null || personal.isBlank() ? "" : "\n用户偏好\n" + personal)
                + (shared == null || shared.isBlank() ? "" : "\n当前项目约定\n" + shared);
    }
    public record Window(long capacity, long output, long threshold, long target) {
        public long inputLimit() {
            return Math.min(capacity - Math.max(1, output), capacity * threshold / 100);
        }
        public long targetTokens() { return Math.min(inputLimit(), capacity * target / 100); }
        public boolean shouldCompact(long estimate) { return estimate >= inputLimit(); }
    }
    /** The host marks protected groups such as user requirements, pending operations and the latest receipts. */
    public record Group<M>(List<M> messages, boolean required) {
        public Group { messages = List.copyOf(messages); }
    }

    /** select_retained_items: keep pins whole, spend the remaining budgets newest first, restore order. */
    public static <M> Optional<List<M>> retainNewest(Window window, List<Group<M>> groups,
            long fixedTokens, long toolBytes, ToLongFunction<List<M>> tokens, ToLongFunction<List<M>> outputBytes) {
        long used = fixedTokens;
        BitSet selected = new BitSet(groups.size());
        for (int i = 0; i < groups.size(); i++) {
            var group = groups.get(i);
            if (!group.required()) continue;
            used += tokens.applyAsLong(group.messages());
            toolBytes -= outputBytes.applyAsLong(group.messages());
            selected.set(i);
        }
        if (used > window.inputLimit() || toolBytes < 0) return Optional.empty();
        long remaining = window.targetTokens() - used;
        for (int i = groups.size() - 1; i >= 0 && remaining > 0; i--) {
            if (selected.get(i)) continue;
            var items = groups.get(i).messages();
            remaining -= tokens.applyAsLong(items);
            toolBytes -= outputBytes.applyAsLong(items);
            if (remaining < 0 || toolBytes < 0) break;
            selected.set(i);
        }
        return Optional.of(selected.stream().mapToObj(groups::get).flatMap(g -> g.messages().stream()).toList());
    }

    /** compact.rs: only a window overflow returns empty. Never retry other failures or split a call batch. */
    public static <M,T> Optional<T> retryOnOverflow(List<Group<M>> groups, Function<List<M>, Optional<T>> attempt) {
        var remaining = new ArrayList<>(groups);
        while (!remaining.isEmpty()) {
            var result = attempt.apply(remaining.stream().flatMap(g -> g.messages().stream()).toList());
            if (result.isPresent()) return result;
            int index = 0;
            while (index < remaining.size() && remaining.get(index).required()) index++;
            if (index == remaining.size()) break;
            remaining.remove(index);
        }
        return Optional.empty();
    }

    /** truncate_middle_with_marker: the marker itself counts against the UTF-8 byte limit. */
    public static String truncateMiddle(String text, long maxBytes, String marker) {
        byte[] data = text.getBytes(StandardCharsets.UTF_8);
        if (data.length <= maxBytes) return text;
        int limit = (int) Math.max(0, maxBytes);
        int room = limit - marker.getBytes(StandardCharsets.UTF_8).length;
        int end = room < 0 ? limit : (room + 1) / 2;
        while (end > 0 && (data[end] & 0xc0) == 0x80) end--;
        String prefix = new String(data, 0, end, StandardCharsets.UTF_8);
        if (room < 0) return prefix;
        int start = data.length - room / 2;
        while (start < data.length && (data[start] & 0xc0) == 0x80) start++;
        return prefix + marker + new String(data, start, data.length - start, StandardCharsets.UTF_8);
    }

    /** Keep calls paired with results. Oversize individual groups are represented as bounded plain text. */
    public static <M> List<List<M>> chunks(List<List<M>> groups, long limit, Function<List<M>,Long> tokens,
                                           Function<List<M>,M> shorten) {
        var chunks = new ArrayList<List<M>>();
        var current = new ArrayList<M>();
        long used = 0;
        for (var group : groups) {
            long size = tokens.apply(group);
            if (used + size > limit && !current.isEmpty()) {
                chunks.add(List.copyOf(current));
                current.clear();
                used = 0;
            }
            if (size > limit) current.add(shorten.apply(group));
            else current.addAll(group);
            used += size;
        }
        if (!current.isEmpty()) chunks.add(List.copyOf(current));
        return chunks;
    }
    public static long tokens(String value) {
        return (value.getBytes(StandardCharsets.UTF_8).length + 3L) / 4L;
    }
}
