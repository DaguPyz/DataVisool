// Agent accounting adapted from Codex rollout budgets. Counters survive suspension.
package com.zsq.agent;

import java.util.LinkedHashMap;
import java.util.Map;


/** 每轮任务的累计授权和用量；恢复及前端交互后的续跑均不重置。 */
public class AgentBudget {
    protected static final Map<String, String> USAGE_KEYS = Map.of(
            "maxTotalTokens", "totalTokens", "maxModelCalls", "modelCalls", "maxToolCalls", "toolCalls",
            "maxWriteCalls", "writeCalls", "maxFrontendInteractions", "frontendInteractions", "maxDurationMs", "elapsedMs");
    protected static final Map<String, Long> MAX_LIMITS = Map.of(
            "maxTotalTokens", 10_000_000L, "maxModelCalls", 1_000L, "maxToolCalls", 5_000L,
            "maxWriteCalls", 1_000L, "maxFrontendInteractions", 500L, "maxDurationMs", 86_400_000L);
    private final Map<String, Object> limits;
    protected final Map<String, Object> usage;
    private final long startedNanos = System.nanoTime();
    private final long previousElapsedMs;

    public AgentBudget(Map<String, Object> limits, Map<String, Object> usage) {
        this.limits = new LinkedHashMap<>(limits);
        this.usage = new LinkedHashMap<>(usage);
        this.usage.putIfAbsent("inputTokens", 0L);
        this.usage.putIfAbsent("outputTokens", 0L);
        this.usage.putIfAbsent("totalTokens", number(usage, "inputTokens") + number(usage, "outputTokens"));
        this.usage.putIfAbsent("contextInputTokens", number(usage, "inputTokens"));
        previousElapsedMs = number(usage, "elapsedMs");
    }

    public void reserveModelCall() {
        checkTime();
        check("maxModelCalls", number(usage, "modelCalls") + 1, "模型调用预算已用尽");
        check("maxTotalTokens", number(usage, "totalTokens") + 1, "累计 Token 预算已用尽");
        increment("modelCalls");
    }

    public void checkToolBatch(long tools, long writes, long interactions) {
        checkTime();
        check("maxToolCalls", number(usage, "toolCalls") + tools, "工具调用预算已用尽");
        check("maxWriteCalls", number(usage, "writeCalls") + writes, "写入调用预算已用尽");
        check("maxFrontendInteractions", number(usage, "frontendInteractions") + interactions, "前端交互预算已用尽");
    }

    public void recordTool(boolean write, boolean frontend) {
        increment("toolCalls");
        if (write) increment("writeCalls");
        if (frontend) increment("frontendInteractions");
    }

    public void recordFrontendInteraction() { increment("frontendInteractions"); }
    public long recordToolOutcome(String status) {
        if (failedStatus(status)) increment("consecutiveFailures");
        else if (java.util.Set.of("applied", "completed", "appended").contains(status)) metadata("consecutiveFailures", 0L);
        return number(usage, "consecutiveFailures");
    }
    public static boolean failedStatus(String status) { return java.util.Set.of("failed", "rejected", "declined").contains(status); }

    public void addTokens(long input, long output) {
        addTokens(input, output, input + output);
    }
    protected void addTokens(long input, long output, long total) {
        usage.put("inputTokens", number(usage, "inputTokens") + input);
        usage.put("outputTokens", number(usage, "outputTokens") + output);
        usage.put("totalTokens", number(usage, "totalTokens") + total);
    }
    public void checkTokens() {
        check("maxTotalTokens", number(usage, "totalTokens"), "累计 Token 预算已用尽");
    }

    public void checkTime() {
        check("maxDurationMs", elapsedMs() + 1, "任务时长预算已用尽");
    }

    public Map<String, Object> snapshot() {
        Map<String, Object> snapshot = publicUsage(persistedSnapshot());
        for (String flag : java.util.List.of("tokenBudgetEnabled", "callBudgetEnabled", "durationBudgetEnabled"))
            snapshot.put(flag, enabled(flag));
        USAGE_KEYS.forEach((limit, used) -> snapshot.put("remaining" + limit.substring(3),
                enabled(flagFor(limit)) ? Math.max(0, number(limits, limit) - number(snapshot, used)) : null));
        return snapshot;
    }

    public Map<String, Object> persistedSnapshot() {
        Map<String, Object> snapshot = new LinkedHashMap<>(usage);
        snapshot.put("elapsedMs", elapsedMs());
        return snapshot;
    }

    public static Map<String, Object> publicUsage(Map<String, Object> persisted) {
        Map<String, Object> result = new LinkedHashMap<>(persisted);
        result.remove("_toolGuardState");
        result.remove("_compactionTokenBaseline");
        return result;
    }

    public void metadata(String key, Object value) { usage.put(key, value); }
    public void addCachedTokens(Long cached, Long created) {
        if (cached != null) usage.put("cachedInputTokens", number(usage, "cachedInputTokens") + cached);
        if (created != null) usage.put("cacheCreationInputTokens", number(usage, "cacheCreationInputTokens") + created);
    }
    public void context(long tokens, long capacity, String source) {
        metadata("activeContextTokens", tokens);
        metadata("contextCapacityTokens", capacity);
        metadata("contextCapacitySource", source);
    }
    public long tokensSinceCompaction() {
        return Math.max(0, number(usage, "totalTokens") - number(usage, "_compactionTokenBaseline"));
    }
    public void compacted(long before, long after) {
        increment("compactionCount");
        metadata("compactionBeforeTokens", before);
        metadata("compactionAfterTokens", after);
        metadata("_compactionTokenBaseline", number(usage, "totalTokens"));
    }

    private long elapsedMs() {
        return previousElapsedMs + (System.nanoTime() - startedNanos) / 1_000_000L;
    }

    private void increment(String key) {
        usage.put(key, number(usage, key) + 1);
    }

    private void check(String key, long next, String message) {
        if (enabled(flagFor(key)) && next > number(limits, key)) throw new Exhausted(message);
    }

    protected RuntimeException invalidBudget() { return new IllegalArgumentException("任务预算格式不受支持"); }

    private boolean enabled(String flag) {
        Object value = limits.get(flag);
        if (!(value instanceof Boolean enabled)) throw invalidBudget();
        return enabled;
    }
    private static String flagFor(String key) {
        return "maxTotalTokens".equals(key) ? "tokenBudgetEnabled"
                : "maxDurationMs".equals(key) ? "durationBudgetEnabled" : "callBudgetEnabled";
    }

    public static long number(Map<String, Object> values, String key) {
        Object value = values.get(key);
        return value instanceof Number n ? Math.max(0, n.longValue()) : 0;
    }

    public static final class Exhausted extends RuntimeException {
        Exhausted(String message) { super(message); }
    }
}
