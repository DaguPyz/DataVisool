package com.zsq.datavisoolservice.service.impl.ai;

import com.alibaba.fastjson2.JSON;
import com.zsq.model.Messages.ToolSpecification;
import com.zsq.agent.AgentExtensions.Tool;
import java.util.*;
import com.alibaba.fastjson2.JSONObject;

final class AiAgentToolDefinitions {
    static final List<String> SNAPSHOT_FIELDS = List.of("layer", "config", "base", "style", "data", "filter");
    private static final Map<String,Tool> SCHEMAS;
    private static final Map<String,Map<String,Object>> BACKEND_PRESENTATIONS;
    static {
        var schemas = new LinkedHashMap<String,Tool>();
        var labels = new LinkedHashMap<String,Map<String,Object>>();
        try (var stream = AiAgentToolDefinitions.class.getResourceAsStream("/agent-tools.json")) {
            for (var entry : JSON.parseArray(Objects.requireNonNull(stream).readAllBytes(), JSONObject.class)) {
                var tool = entry.to(Tool.class);
                if (schemas.putIfAbsent(tool.name(), tool) != null)
                    throw new IllegalStateException("重复的工具定义 " + tool.name());
                if (entry.getJSONObject("presentation") != null)
                    labels.put(tool.name(), Map.copyOf(entry.getJSONObject("presentation")));
            }
        } catch (java.io.IOException e) { throw new ExceptionInInitializerError(e); }
        SCHEMAS = Map.copyOf(schemas);
        // Older stored turns may still refer to aliases that are no longer offered to the model.
        labels.put("apply_patch", labels.get("apply_workspace_patch"));
        labels.put("ask_user", labels.get("request_user_input"));
        labels.put("report_progress", Map.of("title", "更新任务状态", "detail", "同步当前执行进度", "hidden", true));
        labels.put("delegate_analysis", Map.of("title", "并行分析", "detail", "汇总子任务结果"));
        BACKEND_PRESENTATIONS = Map.copyOf(labels);
    }

    /** Only display data is kept with the turn. Neither tool execution nor model schemas use it. */
    static void snapshotPresentations(Map<String,Object> context) {
        var labels = new LinkedHashMap<>(BACKEND_PRESENTATIONS);
        if (context.get("toolPresentations") instanceof Map<?,?> offered
                && context.get("frontendTools") instanceof List<?> names) {
            for (Object key : names) {
                if (!(key instanceof String name) || !(offered.get(name) instanceof Map<?,?> label)
                        || !(label.get("title") instanceof String title) || title.isBlank()) continue;
                var view = new LinkedHashMap<String,Object>();
                view.put("title", title);
                view.put("detail", label.get("detail") instanceof String detail ? detail : "");
                if (label.get("subject") instanceof String subject) view.put("subject", subject);
                if (label.get("canvasOperation") instanceof String kind) view.put("canvasOperation", kind);
                if (Boolean.TRUE.equals(label.get("hidden"))) view.put("hidden", true);
                labels.putIfAbsent(name, view);
            }
        }
        context.put("toolPresentations", labels);
    }

    static Map<String,Object> forDisplay(Map<String,Object> context, String type, Map<String,Object> payload) {
        Object key = switch (type) {
            case "tool.requested", "tool.completed", "tool_call", "tool_result" -> payload.get("name");
            case "frontend.effect.requested", "frontend.effect.completed", "frontend_effect" -> payload.get("operationType");
            default -> null;
        };
        if (!(key instanceof String name)) return payload;
        Object label = context.get("toolPresentations") instanceof Map<?,?> labels
                ? labels.get(name) : BACKEND_PRESENTATIONS.get(name);
        if (!(label instanceof Map<?,?>)) return payload;
        var view = new LinkedHashMap<>(payload);
        view.put("presentation", label);
        return view;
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
