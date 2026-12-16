package com.zsq.datavisoolservice.service.impl.ai;

import com.alibaba.fastjson2.JSON;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.model.dto.AiModelVariant;
import com.zsq.datavisoolservice.model.po.AiModelPO;
import com.zsq.model.ModelConfig;
import com.zsq.model.Providers;
import java.util.*;

public final class ModelConnections {
    private ModelConnections() {}

    public static List<AiModelVariant> variants(AiModelPO connection) {
        if (connection.getVariantsJson() != null) return JSON.parseArray(connection.getVariantsJson(), AiModelVariant.class);
        // Old rows stored only a provider. Retain the previous catalog choices until first edit.
        String provider = Providers.normalizeProviderKeyForStorage(connection.getProvider());
        return AiDrivenModelCatalog.listProviders().stream().filter(entry -> provider.equals(entry.provider()))
                .flatMap(entry -> entry.models().stream()).sorted(Comparator.comparing(model -> !Boolean.TRUE.equals(model.isDefault())))
                .map(model -> new AiModelVariant(model.modelName(), model.label(), true,
                        Objects.requireNonNullElse(model.contextWindowTokens(), 32_000L),
                        AiDrivenModelCatalog.resolveMaxOutputTokens(provider, model.modelName(), connection.getMaxTokens()),
                        connection.getTemperature(), true, true, Boolean.TRUE.equals(model.supportsImageInput()),
                        !"anthropic".equals(provider), true, null, null, null)).toList();
    }

    public static String defaultId(AiModelPO connection) {
        if (!Integer.valueOf(1).equals(connection.getIsDefault())) return null;
        if (connection.getDefaultVariant() != null) return connection.getDefaultVariant();
        return variants(connection).stream().filter(AiModelVariant::enabled).map(AiModelVariant::modelId).findFirst().orElse(null);
    }

    public static void configure(AiModelPO target, List<AiModelVariant> variants, String defaultId,
                                 AiModelPO previous, boolean reset) {
        if (variants == null && (previous == null || previous.getVariantsJson() == null)) return;
        if (variants == null) {
            variants = variants(previous);
            if (defaultId == null) defaultId = defaultId(previous);
        }
        var old = new HashMap<String,AiModelVariant>();
        if (previous != null && !reset) variants(previous).forEach(v -> old.put(v.modelId(), v));
        var unique = new LinkedHashMap<String,AiModelVariant>();
        for (var v : variants) {
            if (v == null || v.modelId() == null || v.modelId().isBlank() || !v.modelId().equals(v.modelId().trim())
                    || v.modelId().length() > 255 || v.displayName() == null || v.displayName().isBlank()
                    || v.contextWindow() < 1 || v.contextWindow() > Integer.MAX_VALUE
                    || v.maxTokens() != null && (v.maxTokens() <= 0 || v.maxTokens() >= v.contextWindow())
                    || v.temperature() != null && (!Double.isFinite(v.temperature()) || v.temperature() < 0 || v.temperature() > 2))
                throw new AppException(400, "请检查型号、上下文窗口、输出上限和温度");
            var prior = old.get(v.modelId());
            var clean = v.tested(null, null, null);
            if (prior != null && prior.tested(null, null, null).equals(clean)) clean = prior;
            if (unique.putIfAbsent(v.modelId(), clean) != null) throw new AppException(400, "同一连接下的模型 ID 必须唯一");
        }
        var selected = unique.get(defaultId);
        boolean active = target.getEnabled() == 1 && selected != null && selected.enabled();
        target.setIsDefault(active ? 1 : 0);
        target.setDefaultVariant(active ? defaultId : null);
        target.setVariantsJson(JSON.toJSONString(unique.values()));
    }

    public static ModelConfig resolve(AiModelPO connection, String id) {
        if (!Integer.valueOf(1).equals(connection.getEnabled())) throw new AppException(400, "连接已停用，请重新选择");
        String provider = Providers.normalizeProviderKeyForStorage(connection.getProvider());
        String key = connection.getApiKey();
        if (AiModelApiKeyCodec.isEncrypted(key)) key = AiModelApiKeyCodec.decrypt(key);
        if (connection.getVariantsJson() == null) {
            if (id == null) id = connection.getName();
            return new ModelConfig(provider, connection.getBaseUrl(), key, id, connection.getTemperature(),
                    AiDrivenModelCatalog.resolveMaxOutputTokens(provider, id, connection.getMaxTokens()),
                    AiDrivenModelCatalog.contextWindowTokens(provider, id), true, true,
                    AiModelCapabilitySupport.supportsImageInput(provider, id), !"anthropic".equals(provider), true);
        }
        String modelId = id == null ? defaultId(connection) : id;
        var model = variants(connection).stream().filter(v -> v.enabled() && v.modelId().equals(modelId)).findFirst()
                .orElseThrow(() -> new AppException(400, "所选型号已停用或不存在，请重新选择"));
        return new ModelConfig(provider, connection.getBaseUrl(), key, model.modelId(), model.temperature(), model.maxTokens(),
                model.contextWindow(), model.streaming(), model.tools(), model.vision(), model.structured(), model.reasoning());
    }
}
