// Derived from Codex agent/control.rs, skills.rs, mcp_tool_call.rs and hook_runtime.rs.
package com.zsq.agent;

import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;

/** Per-application extensions. Credentials, allowed servers and authorization come from the host. */
public final class AgentExtensions {
    public record Scope(String user, String project, String thread, String turn, String call) {}
    public interface Mcp {
        List<Tool> listTools();
        String callTool(Scope scope, String name, Map<String,Object> arguments);
        /** Approval must match this invocation, including its arguments. Unconfigured approvals fail closed. */
        default boolean authorize(Scope scope, Tool tool, Map<String,Object> arguments) {
            return "read".equals(tool.permission());
        }
    }
    public record Tool(String name, String description, String executor, String permission, Map<String,Object> parameters) {
        public Tool {
            if (name == null || !name.matches("[a-zA-Z0-9_-]{1,64}") || !Set.of("frontend","backend").contains(executor)
                    || !Set.of("read","write","approval").contains(permission) || !"object".equals(parameters.get("type")))
                throw new IllegalArgumentException("无效工具定义");
            parameters = Map.copyOf(parameters);
        }
    }
    private final Map<String,String> skills = new ConcurrentHashMap<>();
    private final Map<Tool,Mcp> tools = new ConcurrentHashMap<>();
    private final List<BiConsumer<String,String>> hooks = new CopyOnWriteArrayList<>();
    public AutoCloseable skill(String name, String instructions) {
        if (skills.putIfAbsent(name, instructions) != null) throw new IllegalArgumentException(name);
        return () -> skills.remove(name, instructions);
    }
    public String instructions(Collection<String> selected) {
        return String.join("\n", selected.stream().map(skills::get).filter(Objects::nonNull).toList());
    }
    public AutoCloseable hook(BiConsumer<String,String> callback) {
        hooks.add(callback);
        return () -> hooks.remove(callback);
    }
    public void emit(String event, String turnId) { hooks.forEach(hook -> hook.accept(event, turnId)); }
    public synchronized AutoCloseable connect(Mcp server) {
        var entries = List.copyOf(server.listTools());
        var names = new HashSet<String>();
        tools.keySet().forEach(tool -> names.add(tool.name()));
        for (var entry : entries)
            if (!"backend".equals(entry.executor()) || !names.add(entry.name())) throw new IllegalArgumentException(entry.name());
        entries.forEach(entry -> tools.put(entry, server));
        return () -> entries.forEach(entry -> tools.remove(entry, server));
    }
    public List<Tool> tools() { return List.copyOf(tools.keySet()); }
    public String call(Scope scope, Tool tool, Map<String,Object> args, boolean readOnly) {
        var server = tools.get(tool);
        ToolArguments.validate(tool.parameters(), args);
        if (server == null || readOnly && !"read".equals(tool.permission())
                || !server.authorize(scope, tool, args) || server != tools.get(tool)) throw new SecurityException(tool.name());
        return server.callTool(scope, tool.name(), args);
    }

    public record Child(String id, String assignment, AgentContext<String> context) {}
    public List<String> delegate(List<String> assignments, Function<Child,String> run) {
        if (assignments.isEmpty() || assignments.size() > 8) throw new IllegalArgumentException("子任务应为 1 到 8 个");
        var tasks = assignments.stream().map(task -> new Child(UUID.randomUUID().toString(), task,
                        new AgentContext<>(List.of(task))))
                .map(child -> CompletableFuture.supplyAsync(() -> run.apply(child))).toList();
        CompletableFuture.allOf(tasks.toArray(CompletableFuture[]::new)).join();
        return tasks.stream().map(CompletableFuture::join).toList();
    }
}
