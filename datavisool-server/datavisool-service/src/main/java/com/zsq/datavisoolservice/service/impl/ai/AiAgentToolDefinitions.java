package com.zsq.datavisoolservice.service.impl.ai;

import com.alibaba.fastjson2.JSON;
import com.zsq.model.Messages.ToolSpecification;
import com.zsq.agent.AgentExtensions.Tool;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

final class AiAgentToolDefinitions {
    static final List<String> SNAPSHOT_FIELDS = List.of("layer", "config", "base", "style", "data", "filter");
    private static final Map<String,Tool> SCHEMAS = load();
    private static Map<String,Tool> load() {
        try (var stream = AiAgentToolDefinitions.class.getResourceAsStream("/agent-tools.json")) {
            return JSON.parseArray(Objects.requireNonNull(stream).readAllBytes(), Tool.class)
                    .stream().collect(Collectors.toUnmodifiableMap(Tool::name, Function.identity()));
        } catch (java.io.IOException e) { throw new ExceptionInInitializerError(e); }
    }
    static boolean known(String name) { return SCHEMAS.containsKey(name); }
    static boolean frontend(String name) {
        return known(name) && "frontend".equals(SCHEMAS.get(name).executor());
    }
    static boolean writes(String name) {
        return known(name) && !"read".equals(SCHEMAS.get(name).permission());
    }
    static ToolSpecification specification(String name) {
        if (!SCHEMAS.containsKey(name)) throw new IllegalArgumentException("缺少工具定义 " + name);
        Tool tool = SCHEMAS.get(name);
        return new ToolSpecification(name, tool.description(), tool.parameters());
    }
}
