package com.zsq.model;

import com.zsq.model.Messages.*;
import dev.langchain4j.model.anthropic.*;
import dev.langchain4j.model.catalog.ModelDescription;
import dev.langchain4j.model.chat.ChatModel;
import dev.langchain4j.model.chat.StreamingChatModel;
import dev.langchain4j.model.chat.request.ResponseFormat;
import dev.langchain4j.model.chat.response.CompleteToolCall;
import dev.langchain4j.model.chat.response.PartialResponse;
import dev.langchain4j.model.chat.response.PartialResponseContext;
import dev.langchain4j.model.chat.response.PartialThinking;
import dev.langchain4j.model.chat.response.PartialToolCall;
import dev.langchain4j.model.chat.response.StreamingChatResponseHandler;
import dev.langchain4j.model.chat.response.StreamingHandle;
import dev.langchain4j.model.openai.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.util.function.BooleanSupplier;

/** LangChain4j is the sole transport. Never replay a partially delivered stream. */
public class ModelClient {
    // 列表查询要给首次 HTTPS 握手留出时间，浏览器在 30 秒后才取消等待。
    private static final Duration LIST_CONNECT_TIMEOUT = Duration.ofSeconds(20);
    private static final Duration LIST_TIMEOUT = Duration.ofSeconds(25);

    public interface Events {
        void text(String text);
        default void tool(ToolExecutionRequest call) {}
        default void completed(ChatResponse response) {}
        default void failed(RuntimeException error) {}
    }
    public static final class WindowExceeded extends RuntimeException {
        public WindowExceeded(Throwable cause) { super("模型上下文窗口不足", cause); }
    }
    private record Endpoint(ModelConfig config, boolean stream) {}
    private final Map<Endpoint,Object> models = new LinkedHashMap<>(32, .75f, true) {
        protected boolean removeEldestEntry(Map.Entry<Endpoint,Object> entry) { return size() > 32; }
    };
    public ChatResponse request(ModelConfig config, ChatRequest request, Duration remaining,
                                BooleanSupplier cancelled, Events stream, int retries) {
        try {
            validate(config, request, stream != null);
            long deadline = System.nanoTime() + remaining.toNanos();
            var input = convert(config, request);
            AtomicBoolean emitted = new AtomicBoolean();
            for (int attempt = 0; ; attempt++) {
                check(cancelled, deadline);
                try {
                    var response = invoke(config, input, deadline, cancelled, stream, emitted);
                    if (stream != null) {
                        emitted.set(true);
                        response.aiMessage().toolExecutionRequests().forEach(stream::tool);
                        stream.completed(response);
                    }
                    return response;
                } catch (CompletionException failure) {
                    Throwable cause = failure.getCause();
                    String reason = String.valueOf(cause.getMessage()).toLowerCase(Locale.ROOT);
                    if (!emitted.get() && (reason.contains("context_length_exceeded") || reason.contains("context window")
                            || reason.contains("maximum context length") || reason.contains("prompt is too long")))
                        throw new WindowExceeded(cause);
                    if (reason.contains("reasoning_content") && reason.contains("must be passed back"))
                        throw new IllegalStateException("模型拒绝了请求，工具调用后的历史消息缺少推理字段（reasoning_content）", cause);
                    if (emitted.get() || attempt >= retries || !isTransientFailure(cause))
                        throw new IllegalStateException("模型请求失败，" + cause.getClass().getSimpleName(), cause);
                    long retryAt = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(250L << Math.min(attempt, 4));
                    while (System.nanoTime() < retryAt) {
                        check(cancelled, deadline);
                        java.util.concurrent.locks.LockSupport.parkNanos(20_000_000);
                    }
                }
            }
        } catch (RuntimeException error) {
            if (stream != null) stream.failed(error);
            throw error;
        }
    }
    static boolean isTransientFailure(Throwable failure) {
        boolean retryable = false;
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof dev.langchain4j.exception.NonRetriableException
                    || cause instanceof java.security.cert.CertificateException
                    || cause instanceof java.security.cert.CertPathValidatorException
                    || cause instanceof javax.net.ssl.SSLPeerUnverifiedException
                    || cause instanceof javax.net.ssl.SSLProtocolException
                    || cause instanceof CancellationException || cause instanceof InterruptedException) return false;
            // JDK HttpClient 在握手期间断线时可能只保留 SSLHandshakeException。
            if (cause instanceof javax.net.ssl.SSLHandshakeException) {
                String reason = Objects.toString(cause.getMessage(), "").toLowerCase(Locale.ROOT);
                retryable = reason.contains("remote host terminated the handshake") || reason.contains("connection reset");
            }
            if (cause instanceof dev.langchain4j.exception.RetriableException
                    || cause instanceof java.net.SocketException || cause instanceof java.net.SocketTimeoutException
                    || cause instanceof java.net.http.HttpTimeoutException || cause instanceof java.io.EOFException)
                retryable = true;
        }
        return retryable;
    }

    private static void check(BooleanSupplier cancelled, long deadline) {
        if (Thread.currentThread().isInterrupted() || cancelled.getAsBoolean()) throw new CancellationException("请求已取消");
        if (System.nanoTime() >= deadline) throw new IllegalStateException("模型请求超时");
    }
    private ChatResponse invoke(ModelConfig config, dev.langchain4j.model.chat.request.ChatRequest input,
                                long deadline, BooleanSupplier cancelled, Events stream, AtomicBoolean emitted) {
        Object model = endpoint(new Endpoint(config, stream != null));
        var result = new CompletableFuture<dev.langchain4j.model.chat.response.ChatResponse>();
        var handle = new AtomicReference<StreamingHandle>();
        var job = CompletableFuture.runAsync(() -> {
            try {
                if (result.isDone()) return;
                if (stream == null) result.complete(((ChatModel) model).chat(input));
                else ((StreamingChatModel) model).chat(input, new StreamingChatResponseHandler() {
                    public void onPartialResponse(PartialResponse part, PartialResponseContext context) {
                        handle.set(context.streamingHandle());
                        onPartialResponse(part.text());
                    }
                    public void onPartialResponse(String delta) {
                        if (result.isDone()) return;
                        emitted.set(true);
                        try { stream.text(delta); } catch (Throwable e) { result.completeExceptionally(e); }
                    }
                    public void onPartialThinking(PartialThinking part) { emitted.set(true); }
                    public void onPartialToolCall(PartialToolCall part) { emitted.set(true); }
                    public void onCompleteToolCall(CompleteToolCall call) { emitted.set(true); }
                    public void onCompleteResponse(dev.langchain4j.model.chat.response.ChatResponse reply) {
                        result.complete(reply);
                    }
                    public void onError(Throwable error) { result.completeExceptionally(error); }
                });
            } catch (Throwable e) { result.completeExceptionally(e); }
        });
        try {
            while (true) {
                check(cancelled, deadline);
                try {
                    var response = result.get(Math.min(deadline - System.nanoTime(), 200_000_000L), TimeUnit.NANOSECONDS);
                    check(cancelled, deadline);
                    return decode(response);
                } catch (TimeoutException polling) { /* poll cancellation without replaying */ }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new CancellationException();
        } catch (ExecutionException e) {
            throw new CompletionException(e.getCause());
        } finally {
            if (result.cancel(true) && handle.get() != null) handle.get().cancel();
            job.cancel(true);
        }
    }
    private static void validate(ModelConfig config, ChatRequest request, boolean streaming) {
        if (streaming && !config.streaming()) throw new IllegalArgumentException("型号不支持流式输出");
        if (!config.tools() && !request.toolSpecifications().isEmpty()) throw new IllegalArgumentException("型号不支持工具调用");
        if (request.structured() && (!config.structured() || "anthropic".equals(config.provider())))
            throw new IllegalArgumentException("该型号或协议不支持 JSON 结构化输出");
        if (!config.vision() && request.messages().stream().anyMatch(msg -> msg instanceof UserMessage user
                && user.contents().stream().anyMatch(ImageContent.class::isInstance)))
            throw new IllegalArgumentException("型号不支持图片输入");
    }
    private static boolean needsDeepSeekThinking(ModelConfig config, ChatRequest request) {
        if (!config.reasoning() || !"deepseek".equals(Providers.normalizeProviderKeyForStorage(config.provider())))
            return false;
        // 压缩上下文时不提供新工具，但历史中仍有工具调用和回执，DeepSeek 仍会校验历史消息。
        return !request.toolSpecifications().isEmpty() || request.messages().stream().anyMatch(message ->
                message instanceof ToolExecutionResultMessage || message instanceof AiMessage ai && ai.hasToolExecutionRequests());
    }
    private static ChatMessage withDeepSeekThinking(ChatMessage message) {
        // LangChain4j 1.15.1 会省略空串，仅在发送时用一个空格保留字段，避免改写检查点。
        if (message instanceof AiMessage ai && (ai.thinking() == null || ai.thinking().isEmpty()))
            return new AiMessage(ai.text(), " ", ai.toolExecutionRequests(), ai.attributes());
        return message;
    }
    private static dev.langchain4j.model.chat.request.ChatRequest convert(ModelConfig config, ChatRequest request) {
        var messages = request.messages().stream();
        if (needsDeepSeekThinking(config, request))
            messages = messages.map(ModelClient::withDeepSeekThinking);
        var builder = dev.langchain4j.model.chat.request.ChatRequest.builder()
                .messages(messages.map(MessageCodec::encode).toList());
        if (!request.toolSpecifications().isEmpty()) builder.toolSpecifications(request.toolSpecifications().stream()
                .map(MessageCodec::specification).toList());
        if (request.structured()) builder.responseFormat(ResponseFormat.JSON);
        Integer limit = request.maxOutputTokens();
        if (config.maxTokens() != null) limit = (int) Math.min(limit == null ? Integer.MAX_VALUE : limit, config.maxTokens());
        if (limit != null) {
            if (Set.of("mimo","kimi").contains(config.provider()))
                builder.parameters(OpenAiChatRequestParameters.builder().maxCompletionTokens(limit).build());
            else builder.maxOutputTokens(limit);
        }
        return builder.build();
    }
    private synchronized Object endpoint(Endpoint key) {
        return models.computeIfAbsent(key, ModelClient::build);
    }
    /** 查询连接下可见的型号。新连接尚未配置型号，不能依赖默认型号或对话客户端缓存。 */
    public List<String> listModels(String providerKey, String baseUrl, String apiKey) {
        String provider = Providers.normalizeProviderKeyForStorage(providerKey);
        String url = endpointUrl(provider, baseUrl);
        String key = endpointKey(provider, apiKey);
        List<String> ids = "anthropic".equals(provider)
                ? AnthropicModelPages.list(url, key, LIST_CONNECT_TIMEOUT, LIST_TIMEOUT)
                : OpenAiModelCatalog.builder().baseUrl(url).apiKey(key)
                    .connectTimeout(LIST_CONNECT_TIMEOUT).readTimeout(LIST_TIMEOUT).build().listModels()
                    .stream().map(ModelDescription::name).toList();
        return ids.stream().filter(Objects::nonNull).map(String::trim)
                .map(id -> "gemini".equals(provider) && id.startsWith("models/") ? id.substring(7) : id)
                .filter(id -> !id.isBlank() && id.length() <= 255).distinct().toList();
    }

    private static String endpointUrl(String provider, String baseUrl) {
        String url = baseUrl == null || baseUrl.isBlank() ? Providers.providerDefaultBaseUrl(provider) : baseUrl;
        if (url == null) throw new IllegalArgumentException("请填写接入地址");
        url = url.replaceFirst("/+$", "").replaceFirst("/(chat/completions|responses|messages)$", "");
        if ("anthropic".equals(provider) && !url.endsWith("/v1")) url += "/v1";
        if ("gemini".equals(provider) && !url.endsWith("/openai")) url = url.replaceFirst("/v1(beta)?$", "") + "/v1beta/openai";
        if ("ollama".equals(provider) && !url.endsWith("/v1")) url = url.replaceFirst("/api$", "") + "/v1";
        return url;
    }

    private static String endpointKey(String provider, String key) {
        if ("ollama".equals(provider) && (key == null || key.isBlank())) key = "ollama";
        if (key == null || key.isBlank()) throw new IllegalArgumentException("缺少 API Key");
        return key;
    }

    private static Object build(Endpoint endpoint) {
        var c = endpoint.config();
        var provider = Providers.normalizeProviderKeyForStorage(c.provider());
        String url = endpointUrl(provider, c.baseUrl());
        String key = endpointKey(provider, c.apiKey());
        if ("anthropic".equals(provider)) {
            return endpoint.stream()
                    ? AnthropicStreamingChatModel.builder().baseUrl(url).apiKey(key).modelName(c.modelName())
                        .temperature(c.temperature()).returnThinking(true).build()
                    : AnthropicChatModel.builder().baseUrl(url).apiKey(key).modelName(c.modelName())
                        .temperature(c.temperature()).maxRetries(0).returnThinking(true).build();
        }
        if ("openai".equals(provider) || "grok".equals(provider)) {
            return endpoint.stream()
                    ? OpenAiResponsesStreamingChatModel.builder().baseUrl(url).apiKey(key).modelName(c.modelName())
                        .temperature(c.temperature()).store(false).strictTools(false).build()
                    : OpenAiResponsesChatModel.builder().baseUrl(url).apiKey(key).modelName(c.modelName())
                        .temperature(c.temperature()).store(false).strictTools(false).build();
        }
        // sendThinking 只控制历史消息的回传。DeepSeek 默认启用思考，需要显式关闭。
        Map<String, Object> extra = "deepseek".equals(provider) && !c.reasoning()
                ? Map.of("thinking", Map.of("type", "disabled")) : Map.of();
        return endpoint.stream()
                ? OpenAiStreamingChatModel.builder().baseUrl(url).apiKey(key).modelName(c.modelName())
                    .temperature(c.temperature()).strictTools(false).returnThinking(true)
                    .sendThinking(c.reasoning(), "reasoning_content").customParameters(extra).build()
                : OpenAiChatModel.builder().baseUrl(url).apiKey(key).modelName(c.modelName()).maxRetries(0)
                    .temperature(c.temperature()).strictTools(false).returnThinking(true)
                    .sendThinking(c.reasoning(), "reasoning_content").customParameters(extra).build();
    }
    private static ChatResponse decode(dev.langchain4j.model.chat.response.ChatResponse reply) {
        var u = reply.tokenUsage();
        Integer cached = null, created = null, total = u == null ? null : u.totalTokenCount();
        if (u instanceof OpenAiTokenUsage o && o.inputTokensDetails() != null) cached = o.inputTokensDetails().cachedTokens();
        if (u instanceof AnthropicTokenUsage a) {
            cached = a.cacheReadInputTokens();
            created = a.cacheCreationInputTokens();
            if (total != null) total += Objects.requireNonNullElse(cached, 0) + Objects.requireNonNullElse(created, 0);
        }
        var usage = u == null ? null : new TokenUsage(u.inputTokenCount(), u.outputTokenCount(), total, cached, created);
        String reason = reply.finishReason() == null ? "missing" : reply.finishReason().name().toLowerCase(Locale.ROOT);
        return new ChatResponse((AiMessage) MessageCodec.decode(reply.aiMessage()), usage,
                reason.equals("tool_execution") ? "tool_calls" : reason, reply.modelName(), reply.id());
    }
}
