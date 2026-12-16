/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.impl.ai;

import com.zsq.agent.AgentBudget;
import com.zsq.model.Messages.*;

import com.zsq.datavisoolservice.global.AppException;

import java.util.LinkedHashMap;
import java.util.Map;


/** 每轮任务的累计授权和用量；恢复及前端交互后的续跑均不重置。 */
final class AiAgentBudget extends AgentBudget {
    AiAgentBudget(Map<String,Object> limits, Map<String,Object> usage) { super(limits, usage); }

    @Override protected RuntimeException invalidBudget() { return new AppException(409, "AI 任务预算格式不受支持"); }

    static Map<String, Object> limits(AiAgentRuntimeSettingsService.Execution settings) {
        Map<String, Object> limits = new LinkedHashMap<>();
        limits.put("tokenBudgetEnabled", settings.tokenBudgetEnabled());
        limits.put("callBudgetEnabled", settings.callBudgetEnabled());
        limits.put("durationBudgetEnabled", settings.durationBudgetEnabled());
        limits.put("maxTotalTokens", settings.maxTotalTokens());
        limits.put("maxModelCalls", settings.maxModelCalls());
        limits.put("maxToolCalls", settings.maxToolCalls());
        limits.put("maxWriteCalls", settings.maxWriteCalls());
        limits.put("maxFrontendInteractions", settings.maxFrontendInteractions());
        limits.put("maxDurationMs", settings.maxDurationSeconds() * 1_000L);
        return limits;
    }

    static Map<String, Object> extend(Map<String, Object> limits, Map<String, Object> usage,
                                      Map<String, Object> extension, boolean required) {
        if (extension == null || extension.isEmpty()) {
            if (required) throw new AppException(400, "请至少增加一项预算后继续");
            return new LinkedHashMap<>(limits);
        }
        Map<String, Object> result = new LinkedHashMap<>(limits);
        extension.forEach((key, value) -> {
            if (!USAGE_KEYS.containsKey(key) || !(value instanceof Number n)
                    || !Double.isFinite(n.doubleValue()) || n.doubleValue() != n.longValue()
                    || n.longValue() <= Math.max(number(limits, key), number(usage, USAGE_KEYS.get(key)))
                    || n.longValue() > MAX_LIMITS.get(key)) {
                throw new AppException(400, "新的累计预算必须高于当前上限和已用量，并在允许范围内：" + key);
            }
            result.put(key, n.longValue());
        });
        if (number(result, "maxWriteCalls") > number(result, "maxToolCalls")) {
            throw new AppException(400, "写入调用上限不能超过工具调用上限");
        }
        return result;
    }

    long addUsage(TokenUsage reported, long estimatedInput, long estimatedOutput) {
        long input = reported != null && reported.inputTokenCount() != null ? reported.inputTokenCount() : estimatedInput;
        long output = reported != null && reported.outputTokenCount() != null ? reported.outputTokenCount() : estimatedOutput;
        Long cached = reported == null ? null : count(reported.cached());
        Long created = reported == null ? null : count(reported.created());
        long total = reported != null && reported.totalTokenCount() != null && reported.totalTokenCount() > 0
                ? reported.totalTokenCount() : input + output;
        long context = Math.max(0, total - output);
        addTokens(input, output, total);
        addCachedTokens(cached, created);
        usage.put("contextInputTokens", number(usage, "contextInputTokens") + context);
        metadata("usageEstimated", reported == null || reported.inputTokenCount() == null || reported.outputTokenCount() == null);
        return context;
    }
    private static Long count(Integer value) { return value == null ? null : Math.max(0L, value.longValue()); }

}
