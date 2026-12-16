// Tool discovery and invocation adapted from Codex mcp_tool_call.rs. The host owns the initialized transport.
package com.zsq.agent;

import java.util.*;

/** Client for MCP tools/list and tools/call. Endpoints and authorization are never selected by a model. */
public final class McpTools implements AgentExtensions.Mcp {
    public interface Connection {
        Map<String,Object> request(String method, Map<String,Object> params);
        boolean authorize(AgentExtensions.Scope scope, AgentExtensions.Tool tool, Map<String,Object> args);
    }
    private final Connection connection;
    private final Map<String,String> permissions;
    public McpTools(Connection connection, Map<String,String> permissions) {
        this.connection = Objects.requireNonNull(connection);
        this.permissions = Map.copyOf(permissions);
    }
    public List<AgentExtensions.Tool> listTools() {
        var tools = new ArrayList<AgentExtensions.Tool>();
        var visited = new HashSet<String>();
        String cursor = null;
        do {
            var response = connection.request("tools/list",cursor == null ? Map.of() : Map.of("cursor",cursor));
            if (!(response.get("tools") instanceof List<?> entries)) throw new IllegalArgumentException("Invalid tools/list");
            for (var item : entries) {
                if (!(item instanceof Map<?,?> entry) || !(entry.get("name") instanceof String name)
                        || !permissions.containsKey(name) || !(entry.get("inputSchema") instanceof Map<?,?> raw)) continue;
                var schema = new LinkedHashMap<String,Object>();
                raw.forEach((key,value) -> schema.put((String)key,value));
                tools.add(new AgentExtensions.Tool(name,Objects.toString(entry.get("description"),name),
                        "backend",permissions.get(name),schema));
            }
            cursor = (String)response.get("nextCursor");
            if (cursor != null && !visited.add(cursor)) throw new IllegalStateException("Repeated MCP cursor");
        } while (cursor != null);
        return List.copyOf(tools);
    }
    public boolean authorize(AgentExtensions.Scope actor, AgentExtensions.Tool tool, Map<String,Object> args) {
        return tool.permission().equals(permissions.get(tool.name())) && connection.authorize(actor,tool,args);
    }
    public String callTool(AgentExtensions.Scope scope,String name,Map<String,Object> arguments) {
        var result = connection.request("tools/call",Map.of("name",name,"arguments",arguments));
        if (Boolean.TRUE.equals(result.get("isError"))) throw new IllegalStateException("MCP tool failed: "+name);
        return Objects.toString(result.getOrDefault("structuredContent",result.get("content")),"");
    }
}
