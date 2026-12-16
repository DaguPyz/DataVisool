package com.zsq.model;

import java.util.List;
import java.util.Map;

/** Application messages. No provider or SDK types cross the module boundary. */
public final class Messages {
    private Messages() {}

    public sealed interface ChatMessage permits SystemMessage, UserMessage, AiMessage, ToolExecutionResultMessage {}
    public record SystemMessage(String text) implements ChatMessage {
        public static SystemMessage from(String text) { return new SystemMessage(text); }
    }
    public sealed interface Content permits TextContent, ImageContent {}
    public record TextContent(String text) implements Content {
        public static TextContent from(String text) { return new TextContent(text); }
    }
    public record ImageContent(String data, String mimeType) implements Content {
        public static ImageContent from(String data, String mimeType) { return new ImageContent(data, mimeType); }
    }
    public record UserMessage(List<Content> contents) implements ChatMessage {
        public static UserMessage from(String text) { return new UserMessage(List.of(new TextContent(text))); }
        public static UserMessage from(Content... parts) { return new UserMessage(List.of(parts)); }
        public static UserMessage from(List<Content> parts) { return new UserMessage(List.copyOf(parts)); }
        public String singleText() { return ((TextContent) contents.get(0)).text(); }
    }
    public record ToolExecutionRequest(String id, String name, String arguments) {
        public static Builder builder() { return new Builder(); }
        public Builder toBuilder() { return builder().id(id).name(name).arguments(arguments); }
        public static final class Builder {
            private String id, name, arguments;
            public Builder id(String value) { id = value; return this; }
            public Builder name(String value) { name = value; return this; }
            public Builder arguments(String value) { arguments = value; return this; }
            public ToolExecutionRequest build() { return new ToolExecutionRequest(id, name, arguments); }
        }
    }
    public record ToolSpecification(String name, String description, Map<String,Object> parameters) {
        public String toJson() { return MessageCodec.specification(this).toJson(); }
    }
    public record AiMessage(String text, String thinking, List<ToolExecutionRequest> toolExecutionRequests,
                            Map<String,Object> attributes) implements ChatMessage {
        public boolean hasToolExecutionRequests() { return !toolExecutionRequests.isEmpty(); }
        public static AiMessage from(String text) { return from(text, List.of()); }
        public static AiMessage from(ToolExecutionRequest... requests) { return from(null, List.of(requests)); }
        public static AiMessage from(List<ToolExecutionRequest> requests) { return from(null, requests); }
        public static AiMessage from(String text, List<ToolExecutionRequest> requests) {
            return new AiMessage(text, null, List.copyOf(requests), Map.of());
        }
    }
    public record ToolExecutionResultMessage(String id, String toolName, String text, Boolean isError) implements ChatMessage {
        public static ToolExecutionResultMessage from(String id, String name, String text) {
            return new ToolExecutionResultMessage(id, name, text, null);
        }
        public static ToolExecutionResultMessage from(ToolExecutionRequest call, String text) {
            return from(call.id(), call.name(), text);
        }
    }
    public record TokenUsage(Integer inputTokenCount, Integer outputTokenCount, Integer totalTokenCount,
                             Integer cached, Integer created) {
        public TokenUsage(Integer input, Integer output) { this(input, output, input + output, null, null); }
    }
    public record ChatRequest(List<ChatMessage> messages, List<ToolSpecification> toolSpecifications,
                              Integer maxOutputTokens, boolean structured) {
        public ChatRequest { messages = List.copyOf(messages); toolSpecifications = List.copyOf(toolSpecifications); }
    }
    public record ChatResponse(AiMessage aiMessage, TokenUsage tokenUsage, String finishReason,
                               String modelName, String id) {}
}
