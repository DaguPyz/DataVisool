package com.zsq.datavisoolservice.model.dto;

/** The ID is unique inside one connection. Test results are server-owned. */
public record AiModelVariant(String modelId, String displayName, boolean enabled, long contextWindow,
                             Long maxTokens, Double temperature, boolean streaming, boolean tools,
                             boolean vision, boolean structured, boolean reasoning,
                             Boolean passed, Long elapsedMs, String error) {
    public AiModelVariant tested(Boolean success, Long elapsed, String reason) {
        return new AiModelVariant(modelId, displayName, enabled, contextWindow, maxTokens, temperature,
                streaming, tools, vision, structured, reasoning, success, elapsed, reason);
    }
}
