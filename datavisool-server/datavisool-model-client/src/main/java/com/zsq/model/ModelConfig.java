package com.zsq.model;

public record ModelConfig(String provider, String baseUrl, String apiKey, String modelName, Double temperature,
                          Long maxTokens, Long window, boolean streaming, boolean tools, boolean vision,
                          boolean structured, boolean reasoning) {
    @Override public String toString() { return provider + "/" + modelName; }
}
