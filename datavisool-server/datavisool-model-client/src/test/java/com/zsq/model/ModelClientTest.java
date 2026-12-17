package com.zsq.model;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.zsq.model.Messages.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.CancellationException;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;

class ModelClientTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final List<ToolSpecification> TOOLS = List.of(new ToolSpecification(
            "write_canvas_artifact", "write", Map.of("type", "object", "properties", Map.of())));
    private final ModelClient client = new ModelClient();
    private final ChatRequest prompt = new ChatRequest(List.of(UserMessage.from("hello")),List.of(),128,false);
    private HttpServer server;
    private String url;
    private final AtomicInteger received = new AtomicInteger();
    private volatile String path, input;
    private volatile String method, authorization, anthropicKey, anthropicVersion, query;
    private volatile String nextPage;
    private volatile String output = """
            {"id":"chat-1","model":"demo","choices":[{"index":0,"message":{"role":"assistant","content":"OK"},"finish_reason":"stop"}],
            "usage":{"prompt_tokens":9,"completion_tokens":2,"total_tokens":11}}
            """;
    private volatile int failFirst;
    private volatile int statusCode = 200;
    @BeforeEach void open() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1",0), 0);
        url = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1";
        server.createContext("/", exchange -> {
            path = exchange.getRequestURI().getPath();
            method = exchange.getRequestMethod();
            authorization = exchange.getRequestHeaders().getFirst("Authorization");
            anthropicKey = exchange.getRequestHeaders().getFirst("x-api-key");
            anthropicVersion = exchange.getRequestHeaders().getFirst("anthropic-version");
            query = exchange.getRequestURI().getQuery();
            input = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            int status = received.incrementAndGet() <= failFirst ? 503 : statusCode;
            var body = status == 503 ? "{\"error\":{\"message\":\"unavailable\"}}" : output;
            if (nextPage != null && query != null && query.contains("after_id=first")) body = nextPage;
            exchange.getResponseHeaders().set("Content-Type",body.startsWith("data:") ? "text/event-stream" : "application/json");
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status,bytes.length);
            try (var stream = exchange.getResponseBody()) { stream.write(bytes); }
        });
        server.start();
    }
    @AfterEach void close() { if (server != null) server.stop(0); }
    private ModelConfig config(String provider) {
        return new ModelConfig(provider,url,"fixture-key","demo",null,256L,8000L,true,true,false,true,false);
    }
    private ChatResponse request(String provider, ChatRequest request, ModelClient.Events events) {
        return client.request(config(provider),request,Duration.ofSeconds(6),()->false,events,1);
    }
    @ParameterizedTest
    @ValueSource(strings = {"openai","grok","compatible","deepseek","qwen","kimi","glm","minimax","doubao","hunyuan","mimo"})
    void listsLiveModelsForEachKeyWithoutRequiringAConfiguredModel(String provider) {
        output = """
                {"data":[{"id":"new-model"},{"id":"org/custom"},{"id":"new-model"},{"id":" "}]}
                """;
        assertEquals(List.of("new-model", "org/custom"), client.listModels(provider, url + "/responses/", "first"));
        assertEquals("GET", method);
        assertEquals("/v1/models", path);
        assertEquals("Bearer first", authorization);
        assertEquals("", input);
        output = "{\"data\":[{\"id\":\"second-only\"}]}";
        assertEquals(List.of("second-only"), client.listModels(provider, url + "/chat/completions", "second"));
        assertEquals("Bearer second", authorization);
        output = "{\"data\":[]}";
        assertTrue(client.listModels(provider, url, "second").isEmpty());
        assertEquals(3, received.get());
    }

    @Test void modelListingUsesTheSameGeminiAndOllamaUrlsAsChat() {
        output = "{\"data\":[{\"id\":\"models/gemini-test\"}]}";
        assertEquals(List.of("gemini-test"), client.listModels("google", url, "test"));
        assertEquals("/v1beta/openai/models", path);
        output = "{\"data\":[{\"id\":\"local:small\"}]}";
        assertEquals(List.of("local:small"), client.listModels("ollama", url.replace("/v1", "/api"), null));
        assertEquals("/v1/models", path);
        assertEquals("Bearer ollama", authorization);
    }

    @Test void followsAnthropicPagesAndRejectsARepeatedCursor() {
        output = "{\"data\":[{\"id\":\"first\"}],\"has_more\":true,\"last_id\":\"first\"}";
        nextPage = "{\"data\":[{\"id\":\"last\"}],\"has_more\":false}";
        assertEquals(List.of("first", "last"), client.listModels("claude", url + "/messages", "claude-key"));
        assertEquals("/v1/models", path);
        assertEquals("claude-key", anthropicKey);
        assertEquals("2023-06-01", anthropicVersion);
        assertNull(authorization);
        assertEquals(2, received.get());
        nextPage = output;
        assertThrows(IllegalStateException.class, () -> client.listModels("anthropic", url, "claude-key"));
        assertEquals(4, received.get());
    }

    @Test void listingNeverSubstitutesPresetsForProviderFailures() {
        assertThrows(IllegalArgumentException.class, () -> client.listModels("openai", url, ""));
        assertEquals(0, received.get());
        statusCode = 403;
        output = "{\"error\":{\"message\":\"denied\"}}";
        assertThrows(RuntimeException.class, () -> client.listModels("openai", url, "test"));
        statusCode = 200;
        output = "invalid json";
        assertThrows(RuntimeException.class, () -> client.listModels("compatible", url, "test"));
    }

    @Test void slowHandshakeIsReportedAsTimeoutEvenWhenTheNestedCauseIsAConnectError() {
        var timeout = new java.net.http.HttpConnectTimeoutException("private url");
        timeout.initCause(new java.net.ConnectException("private address"));
        var wrapped = new dev.langchain4j.exception.TimeoutException(timeout);
        assertEquals("获取型号列表超时", ModelListFailure.from(wrapped).reason());
        assertEquals("无法连接厂商，请检查网络或接入地址",
                ModelListFailure.from(new RuntimeException(new java.net.UnknownHostException("internal"))).reason());
        assertThrows(dev.langchain4j.exception.TimeoutException.class,
                () -> AnthropicModelPages.list(url, "test", Duration.ofSeconds(1), Duration.ZERO));
        assertEquals(0, received.get());
    }

    @ParameterizedTest
    @ValueSource(strings = {"openai", "anthropic"})
    void listFailureKeepsStatusButNeverLeaksProviderText(String provider) {
        output = "{\"error\":{\"message\":\"invalid key: private-key\"}}";
        var reasons = Map.of(401, "厂商认证失败，请检查 API Key", 403, "厂商拒绝访问型号列表",
                429, "厂商限制了请求，请稍后重试", 504, "获取型号列表超时");
        reasons.forEach((status, reason) -> {
            statusCode = status;
            var error = assertThrows(RuntimeException.class, () -> client.listModels(provider, url, "private-key"));
            var failure = ModelListFailure.from(error);
            assertEquals(status, failure.httpStatus());
            assertEquals(reason, failure.reason());
            assertFalse(failure.toString().contains("private-key"));
        });
        assertEquals(reasons.size(), received.get());
    }

    @Test void disconnectedTlsHandshakeIsTransientButCertificatesAndProtocolErrorsAreNot() {
        var reset = new javax.net.ssl.SSLHandshakeException("Remote host terminated the handshake");
        assertTrue(ModelClient.isTransientFailure(reset));
        reset.initCause(new java.net.SocketException("Connection reset"));
        assertTrue(ModelClient.isTransientFailure(new java.util.concurrent.CompletionException(reset)));
        var invalid = new javax.net.ssl.SSLHandshakeException("PKIX path building failed");
        invalid.initCause(new java.security.cert.CertificateException("untrusted"));
        assertFalse(ModelClient.isTransientFailure(invalid));
        assertFalse(ModelClient.isTransientFailure(new javax.net.ssl.SSLProtocolException("unsupported")));
        assertFalse(ModelClient.isTransientFailure(new javax.net.ssl.SSLHandshakeException("No matching host name")));
    }

    @Test void droppedOpenAiTlsHandshakeStopsAtTheRetryLimit() throws Exception {
        // 连接建立后读到 TLS 握手就断开，不接收 HTTP 正文或凭证。
        var handshakes = new AtomicInteger();
        try (var listener = new java.net.ServerSocket(0, 8, java.net.InetAddress.getByName("127.0.0.1"))) {
            var dropper = java.util.concurrent.CompletableFuture.runAsync(() -> {
                while (!listener.isClosed()) {
                    try (var socket = listener.accept()) {
                        socket.setSoTimeout(2000);
                        if (socket.getInputStream().read() == 22) handshakes.incrementAndGet();
                    } catch (java.io.IOException error) {
                        if (!listener.isClosed()) throw new java.io.UncheckedIOException(error);
                    }
                }
            });
            url = "https://127.0.0.1:" + listener.getLocalPort() + "/v1";
            try {
                var failure = assertThrows(IllegalStateException.class, () ->
                        client.request(config("openai"), prompt, Duration.ofSeconds(8), () -> false, text -> fail(), 2));
                assertTrue(ModelClient.isTransientFailure(failure), failure.toString());
                assertEquals(3, handshakes.get());
            } finally {
                listener.close();
                dropper.get(3, java.util.concurrent.TimeUnit.SECONDS);
            }
        }
    }

    @Test void streamingRetriesAtMostTwiceBeforeTheFirstDelta() {
        failFirst = 2;
        output = """
                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{"role":"assistant","content":"OK"}}]}

                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}

                data: [DONE]

                """;
        var deltas = new ArrayList<String>();
        client.request(config("compatible"), prompt, Duration.ofSeconds(6), () -> false, deltas::add, 2);
        assertEquals(3, received.get());
        assertEquals(List.of("OK"), deltas);
    }

    @Test void permanentErrorOrCancellationDoesNotReplayTheRequest() {
        statusCode = 401;
        assertThrows(IllegalStateException.class, () -> request("compatible", prompt, delta -> {}));
        assertEquals(1, received.get());
        failFirst = 10;
        assertThrows(CancellationException.class, () -> client.request(config("compatible"), prompt, Duration.ofSeconds(6),
                () -> received.get() >= 2, delta -> {}, 2));
        assertEquals(2, received.get());
    }

    @Test void normalChatRecoversFromTransientFailure() {
        failFirst=1;
        var reply = request("compatible",prompt,null);
        assertEquals("OK",reply.aiMessage().text());
        assertEquals(11,reply.tokenUsage().totalTokenCount());
        assertEquals(2,received.get());
        assertEquals("/v1/chat/completions",path);
        assertTrue(input.contains("hello"));
    }
    @ParameterizedTest
    @ValueSource(strings = {"overflow", "transient"})
    void failureAfterStreamingHasStartedCannotReplayTheRequest(String failure) {
        output = """
                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{"role":"assistant","content":"first"}}]}

                data: [DONE]

                """;
        var deltas = new ArrayList<String>();
        assertThrows(IllegalStateException.class, () -> request("compatible", prompt, delta -> {
            deltas.add(delta);
            if ("transient".equals(failure)) throw new dev.langchain4j.exception.RetriableException("stream closed");
            throw new IllegalStateException("context_length_exceeded");
        }));
        assertEquals(List.of("first"), deltas);
        assertEquals(1, received.get());
    }

    @Test void streamedToolIsReturnedByIdAndCheckpointSurvives() {
        output = """
                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{"role":"assistant","content":"checking"}}]}

                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function","function":{"name":"look","arguments":"{}"}}]}}]}

                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}

                data: [DONE]

                """;
        var events = new ArrayList<String>();
        var reply = request("compatible",new ChatRequest(prompt.messages(),List.of(new ToolSpecification("look","read",Map.of("type","object","properties",Map.of()))),100,false),
                new ModelClient.Events() {
                    public void text(String value) { events.add(value); }
                    public void tool(ToolExecutionRequest call) { events.add(call.id()); }
                    public void completed(ChatResponse response) { events.add("done"); }
                });
        assertEquals(List.of("checking","call-1","done"),events);
        var codec = new MessageCodec();
        var history = codec.messagesFromJson(codec.messagesToJson(List.of(UserMessage.from("look"),reply.aiMessage(),
                ToolExecutionResultMessage.from(reply.aiMessage().toolExecutionRequests().get(0),"found"))));
        output = """
                {"id":"r","model":"demo","choices":[{"index":0,"message":{"role":"assistant","content":"done"},"finish_reason":"stop"}]}
                """;
        assertEquals("done", request("compatible",new ChatRequest(history,List.of(),100,false),null).aiMessage().text());
        assertTrue(input.contains("tool_call_id") && input.contains("call-1") && input.contains("found"));
    }
    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void deepSeekReplaysEveryAssistantTurnAfterToolOnlyReply(boolean streaming) throws Exception {
        var model = new ModelConfig("deepseek", url, "fixture-key", "deepseek-v4-flash",
                null, 256L, 8000L, true, true, false, true, true);
        var history = new ArrayList<ChatMessage>(List.of(UserMessage.from("hello"),
                new AiMessage("OK", " original ", List.of(), Map.of()), UserMessage.from("write")));
        var events = new ArrayList<String>();
        ModelClient.Events listener = streaming ? events::add : null;
        output = streaming ? """
                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{"role":"assistant","reasoning_content":""}}]}

                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function","function":{"name":"write_canvas_artifact","arguments":"{}"}}]}}]}

                data: {"id":"s","model":"demo","choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}

                data: [DONE]

                """ : """
                {"id":"s","model":"demo","choices":[{"index":0,"message":{"role":"assistant","tool_calls":[
                {"id":"call-1","type":"function","function":{"name":"write_canvas_artifact","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}
                """;
        var reply = client.request(model, new ChatRequest(history, TOOLS, 128, false),
                Duration.ofSeconds(6), () -> false, listener, 0).aiMessage();
        assertTrue(events.isEmpty());
        history.add(reply);
        history.add(ToolExecutionResultMessage.from(reply.toolExecutionRequests().get(0), "saved"));
        var codec = new MessageCodec();
        var checkpoint = codec.messagesToJson(history);
        var restored = codec.messagesFromJson(checkpoint);
        output = streaming ? """
                data: {"id":"r","model":"demo","choices":[{"index":0,"delta":{"role":"assistant","content":"done"},"finish_reason":"stop"}]}

                data: [DONE]

                """ : """
                {"id":"r","model":"demo","choices":[{"index":0,"message":{"role":"assistant","content":"done"},"finish_reason":"stop"}]}
                """;
        var completed = client.request(model, new ChatRequest(restored, TOOLS, 128, false),
                Duration.ofSeconds(6), () -> false, listener, 0);
        assertEquals("done", completed.aiMessage().text());
        var sent = JSON.readTree(input).path("messages");
        assertEquals(" original ", sent.at("/1/reasoning_content").asText());
        assertTrue(sent.at("/3/reasoning_content").isTextual(), "tool-only assistant must include reasoning_content");
        assertTrue(sent.at("/3/reasoning_content").asText().isBlank());
        assertEquals("call-1", sent.at("/3/tool_calls/0/id").asText());
        assertEquals("call-1", sent.at("/4/tool_call_id").asText());
        assertEquals("saved", sent.at("/4/content").asText());
        assertFalse(sent.get(4).has("reasoning_content"));
        assertEquals(checkpoint, codec.messagesToJson(restored));
        assertEquals(2, received.get());
    }

    @Test void deepSeekWithoutReasoningDisablesTheProviderDefault() throws Exception {
        var history = List.<ChatMessage>of(UserMessage.from("hello"), AiMessage.from("OK"), UserMessage.from("again"));
        request("deepseek", new ChatRequest(history, TOOLS, 128, false), null);
        var body = JSON.readTree(input);
        assertEquals("disabled", body.at("/thinking/type").asText());
        assertFalse(body.at("/messages/1").has("reasoning_content"));
    }

    @Test void summaryWithToolHistoryAndNoAvailableToolsStillReplaysThinking() throws Exception {
        var model = new ModelConfig("deepseek", url, "fixture-key", "deepseek-v4-flash",
                null, 4096L, 128000L, true, true, false, true, true);
        var write = new ToolExecutionRequest("write", "write_canvas_artifact", "{}");
        var validate = new ToolExecutionRequest("validate", "validate_canvas_artifact", "{}");
        var history = List.<ChatMessage>of(SystemMessage.from("压缩会话"), UserMessage.from("创建标题"),
                AiMessage.from("准备创建"), AiMessage.from(write), ToolExecutionResultMessage.from(write, "saved"),
                new AiMessage(null, "original", List.of(validate), Map.of()),
                ToolExecutionResultMessage.from(validate, "validated"));
        var summary = new ChatRequest(history, List.of(), 4096, false);
        client.request(model, summary, Duration.ofSeconds(6), () -> false, null, 0);
        var body = JSON.readTree(input);
        assertTrue(body.path("tools").isEmpty());
        var messages = body.path("messages");
        assertEquals(history.size(), messages.size());
        for (var message : messages) {
            assertEquals("assistant".equals(message.path("role").asText()), message.path("reasoning_content").isTextual());
        }
        assertEquals("original", messages.at("/5/reasoning_content").asText());
        assertEquals("write", messages.at("/4/tool_call_id").asText());
        assertEquals("validate", messages.at("/6/tool_call_id").asText());
        assertNull(((AiMessage) history.get(3)).thinking());
        request("compatible", summary, null);
        assertFalse(JSON.readTree(input).at("/messages/3").has("reasoning_content"));
    }

    @Test void plainHistoryOnlyNeedsThinkingWhenDeepSeekToolsAreAvailable() throws Exception {
        var history = List.<ChatMessage>of(UserMessage.from("hello"), AiMessage.from("OK"), UserMessage.from("again"));
        for (String provider : List.of("deepseek", "compatible")) {
            var model = new ModelConfig(provider, url, "fixture-key", "demo",
                    null, 256L, 8000L, true, true, false, true, true);
            for (boolean withTools : List.of(false, true)) {
                client.request(model, new ChatRequest(history, withTools ? TOOLS : List.of(), 128, false),
                        Duration.ofSeconds(6), () -> false, null, 0);
                var body = JSON.readTree(input);
                assertFalse(body.has("thinking"));
                assertEquals(withTools && provider.equals("deepseek"), body.at("/messages/1").has("reasoning_content"));
            }
        }
    }

    @Test void missingThinkingErrorExplainsTheFieldWithoutEchoingProviderDetailsOrRetrying() {
        statusCode = 400;
        output = """
                {"error":{"message":"The `reasoning_content` in the thinking mode must be passed back to the API. (request_id: private-id)"}}
                """;
        var error = assertThrows(IllegalStateException.class, () -> request("deepseek", prompt, delta -> {}));
        assertTrue(error.getMessage().contains("reasoning_content"));
        assertFalse(error.getMessage().contains("private-id"));
        assertEquals(1, received.get());
    }

    @Test void openAiUsesResponses() {
        output = """
                {"id":"resp_1","object":"response","created_at":1,"status":"completed","model":"demo",
                "output":[{"type":"message","id":"msg_1","role":"assistant","status":"completed","content":[{"type":"output_text","text":"OK","annotations":[]}]}],
                "usage":{"input_tokens":5,"output_tokens":2,"total_tokens":7}}
                """;
        assertEquals("OK",request("openai",prompt,null).aiMessage().text());
        assertEquals("/v1/responses",path);
        assertTrue(input.contains("hello"));
    }
    @Test void anthropicUsesMessages() {
        output = """
                {"id":"msg_01","type":"message","role":"assistant","model":"demo","content":[{"type":"text","text":"OK"}],
                "stop_reason":"end_turn","usage":{"input_tokens":9,"output_tokens":1}}
                """;
        assertEquals("OK",request("anthropic",prompt,null).aiMessage().text());
        assertEquals("/v1/messages",path);
    }
    @Test void validationAndCancellationPrecedeNetwork() {
        assertThrows(CancellationException.class,()->client.request(config("compatible"),prompt,Duration.ofSeconds(3),()->true,null,0));
        assertThrows(IllegalStateException.class,()->client.request(config("compatible"),prompt,Duration.ZERO,()->false,null,0));
        var image = new ChatRequest(List.of(UserMessage.from(ImageContent.from("YWJj","image/png"))),List.of(),100,false);
        assertThrows(IllegalArgumentException.class,()->request("openai",image,null));
        assertThrows(IllegalArgumentException.class,()->request("anthropic",new ChatRequest(prompt.messages(),List.of(),64,true),null));
        assertEquals(0,received.get());
        assertFalse(config("openai").toString().contains("fixture-key"));
    }
}
