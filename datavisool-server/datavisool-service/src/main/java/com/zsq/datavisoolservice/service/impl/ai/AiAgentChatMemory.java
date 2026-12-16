package com.zsq.datavisoolservice.service.impl.ai;

import com.zsq.agent.AgentContext;
import com.zsq.model.Messages.ChatMessage;
import java.util.List;

public final class AiAgentChatMemory {
    private final String id;
    private final AgentContext<ChatMessage> context;
    public AiAgentChatMemory(String id, List<ChatMessage> initial) {
        this(id, initial, AiAgentRuntimeSettingsService.RuntimeSettings.defaults().context().maxToolResultTokens());
    }
    AiAgentChatMemory(String id, List<ChatMessage> initial, long resultTokens) {
        this.id = id;
        context = new AgentContext<>(initial, message -> AiAgentContextHistory.recordForModel(message, resultTokens));
    }
    public String id() { return id; }
    public List<ChatMessage> messages() { return context.messages(); }
    public List<ChatMessage> checkpoint() { return context.checkpoint(); }
    public void add(ChatMessage message) { context.add(message); }
    public void clear() { context.clear(); }
    public void replace(List<ChatMessage> replacement) { context.replace(replacement); }
}
