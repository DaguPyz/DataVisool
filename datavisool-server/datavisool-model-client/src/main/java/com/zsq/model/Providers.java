package com.zsq.model;

import java.util.Locale;

public final class Providers {
    private Providers() {}
    public static String providerDefaultBaseUrl(String key) {
        return switch (normalizeProviderKeyForStorage(key)) {
            case "openai" -> "https://api.openai.com/v1";
            case "deepseek" -> "https://api.deepseek.com";
            case "qwen" -> "https://dashscope.aliyuncs.com/compatible-mode/v1";
            case "kimi" -> "https://api.moonshot.cn/v1";
            case "glm" -> "https://open.bigmodel.cn/api/paas/v4";
            case "minimax" -> "https://api.minimaxi.com/v1";
            case "doubao" -> "https://ark.cn-beijing.volces.com/api/v3";
            case "hunyuan" -> "https://api.hunyuan.cloud.tencent.com/v1";
            case "gemini" -> "https://generativelanguage.googleapis.com";
            case "grok" -> "https://api.x.ai/v1";
            case "mimo" -> "https://api.xiaomimimo.com/v1";
            case "ollama" -> "http://localhost:11434/v1";
            case "anthropic" -> "https://api.anthropic.com";
            default -> null;
        };
    }

    public static String providerDisplayName(String provider) {
        return switch (normalizeProviderKeyForStorage(provider)) {
            case "openai" -> "OpenAI";
            case "qwen" -> "千问 Qwen";
            case "kimi" -> "Kimi";
            case "glm" -> "智谱 GLM";
            case "minimax" -> "MiniMax";
            case "doubao" -> "豆包（火山方舟）";
            case "hunyuan" -> "腾讯混元";
            case "gemini" -> "Google Gemini";
            case "grok" -> "xAI Grok";
            case "deepseek" -> "DeepSeek";
            case "mimo" -> "小米 MiMo";
            case "anthropic" -> "Anthropic";
            case "ollama" -> "Ollama";
            case "compatible" -> "OpenAI 兼容";
            default -> {
                String trimmed = provider == null ? "" : provider.trim();
                yield trimmed.isEmpty() ? "自定义" : trimmed;
            }
        };
    }

    public static String providerFamily(String provider) {
        return switch (normalizeProviderKeyForStorage(provider)) {
            case "anthropic" -> "anthropic";
            case "gemini" -> "gemini";
            case "grok", "openai" -> "responses";
            case "qwen", "kimi", "glm", "minimax", "doubao", "hunyuan", "deepseek", "mimo", "ollama", "compatible" -> "openai-compatible";
            default -> "openai-compatible";
        };
    }

    public static String normalizeProviderKeyForStorage(String provider) {
        String normalized = normalizeProviderKey(provider);
        if (normalized != null) {
            return normalized;
        }

        String trimmed = provider == null ? "" : provider.trim();
        if (trimmed.isEmpty()) {
            return "compatible";
        }
        return trimmed.toLowerCase(Locale.ROOT);
    }

    private static String normalizeProviderKey(String provider) {
        if (provider == null) {
            return null;
        }

        String normalized = provider.trim().toLowerCase(Locale.ROOT);
        if (normalized.isEmpty()) {
            return null;
        }

        return switch (normalized) {
            case "openai" -> "openai";
            case "qwen", "dashscope" -> "qwen";
            case "kimi", "moonshot" -> "kimi";
            case "glm", "zhipu", "bigmodel" -> "glm";
            case "minimax", "mini-max" -> "minimax";
            case "doubao", "volcengine", "ark" -> "doubao";
            case "hunyuan", "tencent", "tencent-hunyuan" -> "hunyuan";
            case "gemini", "google", "google-gemini" -> "gemini";
            case "grok", "xai", "x-ai" -> "grok";
            case "deepseek" -> "deepseek";
            case "mimo", "xiaomi", "xiaomi-mimo" -> "mimo";
            case "anthropic", "claude" -> "anthropic";
            case "ollama" -> "ollama";
            case "compatible", "openai-compatible", "custom" -> "compatible";
            default -> null;
        };
    }

}
