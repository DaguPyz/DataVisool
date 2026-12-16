package com.zsq.model;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zsq.model.Messages.*;
import dev.langchain4j.data.message.JacksonChatMessageJsonCodec;
import java.util.List;

/** Keep the existing checkpoint wire format readable across upgrades. */
public final class MessageCodec {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final JacksonChatMessageJsonCodec codec = new JacksonChatMessageJsonCodec();

    public List<ChatMessage> messagesFromJson(String json) {
        return codec.messagesFromJson(json).stream().map(MessageCodec::decode).toList();
    }
    public String messagesToJson(List<ChatMessage> messages) {
        return codec.messagesToJson(messages.stream().map(MessageCodec::encode).toList());
    }
    static dev.langchain4j.agent.tool.ToolSpecification specification(ToolSpecification spec) {
        try {
            return dev.langchain4j.agent.tool.ToolSpecification.fromJson(JSON.writeValueAsString(spec))
                    .toBuilder().strict(false).build();
        } catch (Exception error) {
            throw new IllegalArgumentException("无效的工具定义 " + spec.name(), error);
        }
    }
    static dev.langchain4j.data.message.ChatMessage encode(ChatMessage message) {
        if (message instanceof SystemMessage system) return dev.langchain4j.data.message.SystemMessage.from(system.text());
        if (message instanceof UserMessage user) return dev.langchain4j.data.message.UserMessage.from(
                user.contents().stream().<dev.langchain4j.data.message.Content>map(part -> {
                    if (part instanceof TextContent text) return dev.langchain4j.data.message.TextContent.from(text.text());
                    var image = (ImageContent) part;
                    return dev.langchain4j.data.message.ImageContent.from(image.data(), image.mimeType());
                }).toList());
        if (message instanceof AiMessage ai) return dev.langchain4j.data.message.AiMessage.builder()
                .text(ai.text()).thinking(ai.thinking()).attributes(ai.attributes())
                .toolExecutionRequests(ai.toolExecutionRequests().stream().map(call ->
                        dev.langchain4j.agent.tool.ToolExecutionRequest.builder().id(call.id())
                                .name(call.name()).arguments(call.arguments()).build()).toList()).build();
        var result = (ToolExecutionResultMessage) message;
        return dev.langchain4j.data.message.ToolExecutionResultMessage.builder().id(result.id()).toolName(result.toolName())
                .text(result.text()).isError(result.isError()).build();
    }
    static ChatMessage decode(dev.langchain4j.data.message.ChatMessage message) {
        if (message instanceof dev.langchain4j.data.message.SystemMessage system) return SystemMessage.from(system.text());
        if (message instanceof dev.langchain4j.data.message.UserMessage user)
            return UserMessage.from(user.contents().stream().<Content>map(part -> {
                if (part instanceof dev.langchain4j.data.message.TextContent text) return TextContent.from(text.text());
                var image = ((dev.langchain4j.data.message.ImageContent) part).image();
                return ImageContent.from(image.base64Data(), image.mimeType());
            }).toList());
        if (message instanceof dev.langchain4j.data.message.AiMessage ai)
            return new AiMessage(ai.text(), ai.thinking(), ai.toolExecutionRequests().stream()
                    .map(call -> new ToolExecutionRequest(call.id(), call.name(), call.arguments())).toList(), ai.attributes());
        var result = (dev.langchain4j.data.message.ToolExecutionResultMessage) message;
        return new ToolExecutionResultMessage(result.id(), result.toolName(), result.text(), result.isError());
    }
}
