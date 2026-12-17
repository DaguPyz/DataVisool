/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.impl.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.zsq.model.*;
import com.zsq.model.Messages.*;

import com.zsq.datavisoolservice.mapper.AiModelMapper;
import com.zsq.datavisoolservice.model.po.AiModelPO;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.*;

/** 验证完整历史保留、整体摘要、压缩失败及恢复时的派发与记账。 */
class AiAgentContextRuntimeTest {
    @Test void rejectsOldCheckpointBeforeModelDispatch() {
        var fixture = new Fixture(List.of(UserMessage.from("旧请求")), "custom", "custom-model", 512L, false);
        fixture.runtime.run("run", "1");
        assertFalse(fixture.completed);
        assertEquals("AGENT_RUNTIME_ERROR", fixture.failureCode);
        assertTrue(fixture.mainRequests.isEmpty());
    }

    @Test void blankConfigurationDispatchesTheSelectedModelBudget() {
        var messages = List.<ChatMessage>of(UserMessage.from("创建标题"));
        var mimo = new Fixture(messages, "mimo", "mimo-v2.6-flash", null);
        mimo.runtime.run("run", "1");
        assertTrue(mimo.completed);
        assertEquals(131_072, mimo.mainRequests.get(0).maxOutputTokens());
        var pro = new Fixture(messages, "mimo", "mimo-v2.6-pro", null);
        pro.runtime.run("run", "1");
        assertTrue(pro.completed);
        assertEquals(131_072, pro.mainRequests.get(0).maxOutputTokens());
        var custom = new Fixture(messages, "custom", "custom-model", null);
        custom.runtime.run("run", "1");
        assertTrue(custom.completed);
        assertNull(custom.mainRequests.get(0).maxOutputTokens());
        var manual = new Fixture(messages, "mimo", "mimo-v2.6-pro", 1_234L);
        manual.runtime.run("run", "1");
        assertTrue(manual.completed);
        assertEquals(1_234, manual.mainRequests.get(0).maxOutputTokens());
    }

    @Test void resumesCurrentCheckpointWithUpdatedPromptAndCatalogFromRealReceipt() {
        var fixture = new Fixture(List.of(SystemMessage.from("你是画布编辑 Agent。只能使用已提供的工具访问当前项目。\n每个任务开始时必须先调用 update_plan"),
                UserMessage.from("创建标题")));
        fixture.receipts = List.of(new AiAgentService.OperationView("catalog-op", "get_component_catalog", "applied",
                Map.of("catalogVersion", "v1", "components", List.of(Map.of("componentType", "BaseText", "componentName", "文本"))),
                null, null, 1L));
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed);
        var messages = fixture.mainRequests.get(0).messages();
        var system = messages.stream().filter(SystemMessage.class::isInstance).map(SystemMessage.class::cast).findFirst().orElseThrow();
        assertTrue(system.text().contains("可调用 update_plan"));
        assertFalse(system.text().contains("每个任务开始时必须先调用"));
        assertTrue(new MessageCodec().messagesToJson(messages).contains("BaseText"));
    }

    @Test void mainRequestKeepsEveryCatalogEntryAfterResumeAndCompaction() {
        var call = ToolExecutionRequest.builder().id("catalog").name("get_component_catalog").arguments("{}").build();
        var entries = java.util.stream.IntStream.range(0, 51).mapToObj(i ->
                Map.of("componentType", "Type" + i, "componentName", "组件" + i)).toList();
        var fixture = new Fixture(List.of(SystemMessage.from("画布编辑"), UserMessage.from("创建标题"), AiMessage.from(call),
                ToolExecutionResultMessage.from(call, com.alibaba.fastjson2.JSON.toJSONString(
                        Map.of("catalogVersion", "v1", "components", entries))), AiMessage.from("旧分析".repeat(6_300))));
        try (var capture = new AiAgentTraceTestSupport()) {
            fixture.runtime.run("run", "1");
            assertTrue(fixture.completed);
            assertEquals(1, fixture.summaryRequests.size());
            var request = fixture.mainRequests.get(0);
            var result = request.messages().stream().filter(ToolExecutionResultMessage.class::isInstance)
                    .map(ToolExecutionResultMessage.class::cast).filter(message -> "get_component_catalog".equals(message.toolName()))
                    .findFirst().orElseThrow();
            assertEquals(51, com.alibaba.fastjson2.JSON.parseObject(result.text()).getJSONArray("components").size());
            assertTrue(capture.records.stream().anyMatch(record -> "model.request".equals(record.getString("type"))
                    && "main".equals(record.getJSONObject("payload").getString("purpose")) && record.toJSONString().contains("Type50")));
        }
    }

    @Test void debugTraceRetainsSummaryInputAndTheActualCompactedMainRequest() {
        var fixture = new Fixture(List.of(SystemMessage.from("安全边界"), UserMessage.from("用户目标"), AiMessage.from("旧分析".repeat(6_500))));
        try (var capture = new AiAgentTraceTestSupport()) {
            fixture.runtime.run("run", "1");
            var requests = capture.records.stream().filter(r -> "model.request".equals(r.getString("type"))).toList();
            assertEquals(2, requests.size());
            assertEquals("summary", requests.get(0).getJSONObject("payload").getString("purpose"));
            assertEquals("main", requests.get(1).getJSONObject("payload").getString("purpose"));
            assertEquals(com.alibaba.fastjson2.JSON.toJSONString(AiAgentDebugTrace.messages(fixture.summaryRequests.get(0).messages())),
                    requests.get(0).getJSONObject("payload").getJSONArray("messages").toJSONString());
            assertTrue(capture.records.stream().anyMatch(r -> "context.initialized".equals(r.getString("type")) && r.toJSONString().contains("旧分析")));
            assertTrue(requests.get(1).toJSONString().contains("Agent state digest"));
            assertEquals(fixture.context.checkpointStateJson().contains("旧分析"),
                    fixture.summaryRequests.get(0).messages().stream().anyMatch(m -> m instanceof AiMessage ai && ai.text().contains("旧分析")));
            assertTrue(capture.records.stream().anyMatch(r -> "context.compacted".equals(r.getString("type"))));
            assertEquals("segment.ended", capture.records.get(capture.records.size() - 1).getString("type"));
            assertTrue(fixture.completed);
        }
    }

    @Test void failedSummaryPreservesCompleteHistoryAndStopsBeforeMainCall() {
        var fixture = new Fixture(List.of(SystemMessage.from("安全边界"), UserMessage.from("用户目标"),
                AiMessage.from("旧分析".repeat(6_500))));
        fixture.summaryFailure = true;
        fixture.runtime.run("run", "1");
        assertFalse(fixture.completed);
        assertEquals("AGENT_RUNTIME_ERROR", fixture.failureCode);
        assertEquals(1, fixture.summaryRequests.size());
        assertEquals(512, fixture.summaryRequests.get(0).maxOutputTokens());
        assertTrue(fixture.mainRequests.isEmpty());
        assertEquals(1L, fixture.usage.get("modelCalls"));
        assertFalse(fixture.events.contains("agent.context_compaction.completed"));
        assertEquals(0L, fixture.usage.getOrDefault("compactionCount", 0L));
        assertEquals(new MessageCodec().messagesFromJson(fixture.context.checkpointStateJson()),
                new MessageCodec().messagesFromJson(fixture.checkpoints.get(fixture.checkpoints.size() - 1)));
    }

    @Test void currentImageRequiresVisionEvenWhenResumingFromACheckpoint() {
        var attachments = List.of(Map.<String, Object>of("mimeType", "image/png", "dataUrl", "data:image/png;base64,YWJj"));
        var current = UserMessage.from(TextContent.from("分析图片"), ImageContent.from("YWJj", "image/png"));
        var textOnly = new Fixture(List.of(current), "deepseek", "deepseek-v4-flash", 512L);
        textOnly.attachments = attachments;
        textOnly.runtime.run("run", "1");
        assertTrue(textOnly.failureMessage.contains("不支持图片输入"));
        assertTrue(textOnly.mainRequests.isEmpty());
        assertTrue(textOnly.summaryRequests.isEmpty());

        var vision = new Fixture(List.of(current), "openai", "gpt-4o", 512L);
        vision.attachments = attachments;
        vision.runtime.run("run", "1");
        assertTrue(vision.completed);
        assertTrue(vision.mainRequests.get(0).messages().contains(current));
    }

    @Test void largeHistoricalImagesAreExcludedBeforeWindowEstimationAndSummaryChunking() {
        var image = ImageContent.from("YWJj".repeat(20_000), "image/png");
        var history = List.<ChatMessage>of(UserMessage.from(image),
                UserMessage.from(TextContent.from("第一段"), image, TextContent.from("第二段")),
                UserMessage.from("只看文字"));
        for (boolean trigger : List.of(false, true)) {
            var messages = new ArrayList<>(history);
            if (trigger) messages.add(0, AiMessage.from("旧分析".repeat(6_500)));
            var fixture = new Fixture(messages);
            fixture.runtime.run("run", "1");
            assertTrue(fixture.completed, fixture.failureMessage);
            assertEquals(trigger ? 1 : 0, fixture.summaryRequests.size());
            assertEquals(1, fixture.mainRequests.size());
            var requests = new ArrayList<>(fixture.summaryRequests);
            requests.addAll(fixture.mainRequests);
            for (var request : requests) {
                assertFalse(new MessageCodec().messagesToJson(request.messages()).contains("YWJj"));
                assertTrue(request.messages().contains(UserMessage.from("[历史图片已省略]")));
                assertTrue(request.messages().contains(UserMessage.from(TextContent.from("第一段"), TextContent.from("第二段"))));
                assertTrue(request.messages().contains(UserMessage.from("只看文字")));
            }
        }
    }

    @Test void oversizedProtectedInputStopsBeforeAnyModelCall() {
        var fixture = new Fixture(List.of(SystemMessage.from("安全边界"), UserMessage.from("要求".repeat(30_000))));
        fixture.runtime.run("run", "1");
        assertEquals("AGENT_CONTEXT_TOO_LARGE", fixture.failureCode);
        assertTrue(fixture.summaryRequests.isEmpty());
        assertTrue(fixture.mainRequests.isEmpty());
        assertFalse(fixture.completed);
    }

    @Test void impossibleWindowAfterSummaryAccountsForCallAndStopsMainDispatch() {
        var fixture = new Fixture(List.of(SystemMessage.from("安全边界".repeat(5_000)), UserMessage.from("要求")));
        fixture.runtime.run("run", "1");
        assertEquals("AGENT_CONTEXT_TOO_LARGE", fixture.failureCode);
        assertEquals(1, fixture.summaryRequests.size());
        assertTrue(fixture.mainRequests.isEmpty());
        assertEquals(1L, fixture.usage.get("modelCalls"));
        assertEquals(220L, fixture.usage.get("totalTokens"));
    }

    @Test void restoredWindowUsesActualOperationReceiptInsteadOfRepeatingPendingResult() {
        var call = com.zsq.model.Messages.ToolExecutionRequest.builder().id("patch")
                .name("patch_canvas_components").arguments("{}").build();
        var fixture = new Fixture(List.of(SystemMessage.from("安全边界"), UserMessage.from("修改组件"),
                AiMessage.from(call), ToolExecutionResultMessage.from(call,
                "{\"status\":\"pending\",\"result\":{\"operationId\":\"op-1\"}}")));
        fixture.receipts = List.of(new AiAgentService.OperationView("op-1", "patch_canvas_components", "applied",
                Map.of("componentIds", List.of("component-1")), "1", "2", 123L));
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed);
        var result = fixture.mainRequests.get(0).messages().stream().filter(ToolExecutionResultMessage.class::isInstance)
                .map(ToolExecutionResultMessage.class::cast).findFirst().orElseThrow();
        assertEquals("applied", AiAgentContextHistory.facts(result.text()).get("status"));
        assertTrue(result.text().contains("component-1"));
        assertTrue(fixture.summaryRequests.isEmpty());
    }

    @Test void appliedWriteDoesNotDeletePreviousCompletionOrReportCompaction() {
        var call = com.zsq.model.Messages.ToolExecutionRequest.builder().id("patch")
                .name("patch_canvas_components").arguments("{}").build();
        var fixture = new Fixture(List.of(SystemMessage.from("安全边界"), UserMessage.from("生成标题"),
                AiMessage.from("标题已生成"), UserMessage.from("生成图标"),
                AiMessage.from("写入前的过时分析"), AiMessage.from(call), ToolExecutionResultMessage.from(call,
                "{\"status\":\"applied\",\"result\":{\"operationId\":\"op-1\",\"revision\":\"2\"}}")));
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed);
        assertEquals(0L, fixture.usage.getOrDefault("compactionCount", 0L));
        assertEquals(new MessageCodec().messagesFromJson(fixture.context.checkpointStateJson()),
                fixture.mainRequests.get(0).messages());
        assertTrue(fixture.mainRequests.get(0).messages().contains(AiMessage.from("标题已生成")));
        assertFalse(fixture.events.contains("agent.context_compaction.completed"));
        assertTrue(fixture.summaryRequests.isEmpty());
    }

    @Test void cumulativeBillingDoesNotTriggerCompactionOfASmallActiveWindow() {
        var fixture = new Fixture(List.of(UserMessage.from("继续创建标题")), "deepseek", "deepseek-v4-flash", 512L);
        fixture.executionUsage.put("totalTokens", 950_000L);
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed, fixture.failureMessage);
        assertTrue(fixture.summaryRequests.isEmpty());
        assertEquals(1, fixture.mainRequests.size());
        assertEquals(950_110L, fixture.usage.get("totalTokens"));
        assertEquals(110L, fixture.usage.get("activeContextTokens"));
        assertFalse(fixture.events.contains("agent.context_compaction.started"));
    }

    @Test void completedContextIncludesLatestOutputInEventAndSavedUsage() {
        var fixture = new Fixture(List.of(UserMessage.from("更新颜色")), "deepseek", "deepseek-v4-flash", 8_192L);
        fixture.executionUsage.put("totalTokens", 22_000L);
        fixture.mainUsage = new TokenUsage(50_000, 1_000, 51_000, 20_000, null);
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed, fixture.failureMessage);
        assertEquals(51_000L, fixture.completedUsage.get("activeContextTokens"));
        assertEquals(51_000L, fixture.usage.get("activeContextTokens"));
        assertEquals(50_000L, fixture.usage.get("contextInputTokens"));
        assertEquals(73_000L, fixture.usage.get("totalTokens"));
    }

    @Test void completedContextIncludesEstimatedOutputWhenUsageIsMissing() {
        var fixture = new Fixture(List.of(UserMessage.from("更新颜色")));
        fixture.mainUsage = null;
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed, fixture.failureMessage);
        assertTrue(AiAgentBudget.number(fixture.usage, "outputTokens") > 0);
        assertEquals(fixture.usage.get("totalTokens"), fixture.usage.get("activeContextTokens"));
    }

    @Test void automaticCompactionKeepsNewestCompleteBatchesInsteadOfOneMarkerPerOldCall() {
        var history = new ArrayList<ChatMessage>();
        history.add(UserMessage.from("继续调整柱状图"));
        for (int i = 0; i < 43; i++) {
            var call = new ToolExecutionRequest("call-" + new UUID(0, i), "get_component_document", "{}");
            history.add(AiMessage.from(call));
            history.add(ToolExecutionResultMessage.from(call, "{\"text\":\"" + "x".repeat(1_413) + "\"}"));
        }
        var fixture = new Fixture(history);
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed, fixture.failureMessage);
        assertEquals(history, fixture.summaryRequests.stream().flatMap(r -> r.messages().stream().skip(1)).toList());
        assertEquals(1, fixture.mainRequests.size());
        var active = fixture.mainRequests.get(0).messages();
        assertEquals(active, AiAgentContextHistory.normalize(active));
        assertTrue(AiAgentContextHistory.toolBytes(active) <= 8_192);
        var results = active.stream().filter(ToolExecutionResultMessage.class::isInstance).toList();
        assertEquals(5, results.size());
        assertEquals(history.subList(history.size() - 10, history.size()), active.subList(active.size() - 10, active.size()));
        assertTrue(active.contains(history.get(0)));
    }

    @Test void compactionOverflowRetriesWithWholeBatchesAndNeverReplaysAnAppliedWrite() {
        var write = new ToolExecutionRequest("write", "patch_canvas_components", "{}");
        var read = new ToolExecutionRequest("read", "get_component_document", "{}");
        var last = new ToolExecutionRequest("last", "read_workspace_file", "{}");
        var current = UserMessage.from("继续调整");
        var fixture = new Fixture(List.of(AiMessage.from(write, read),
                ToolExecutionResultMessage.from(write, "{\"operationId\":\"op-1\",\"status\":\"applied\"}"),
                ToolExecutionResultMessage.from(read, "done"), AiMessage.from("之前的分析"), current,
                AiMessage.from(last), ToolExecutionResultMessage.from(last, "current")));
        fixture.mainOverflows = 2;
        fixture.summaryOverflows = 1;
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed, fixture.failureMessage);
        assertEquals(3, fixture.mainRequests.size());
        assertEquals(2, fixture.summaryRequests.size());
        var retry = fixture.summaryRequests.get(1).messages();
        assertEquals(fixture.summaryRequests.get(0).messages().subList(4, 8), retry.subList(1, retry.size()));
        assertEquals(5L, fixture.usage.get("modelCalls"));
        assertEquals(330L, fixture.usage.get("totalTokens"));
        assertEquals(0L, AiAgentBudget.number(fixture.usage, "toolCalls"));
        var finalMessages = fixture.mainRequests.get(2).messages();
        assertTrue(finalMessages.size() < fixture.mainRequests.get(1).messages().size());
        assertFalse(finalMessages.contains(AiMessage.from(write, read)));
        assertEquals(finalMessages, AiAgentContextHistory.normalize(finalMessages));
        assertTrue(finalMessages.contains(current));
        assertTrue(finalMessages.contains(AiMessage.from(last)));
        assertTrue(AiAgentContextHistory.stateDigest(finalMessages, 512).contains("op-1"));
    }

    @Test void summaryOverflowStopsAtOneBatchWithoutReplacingTheOriginalCheckpoint() {
        var call = new ToolExecutionRequest("write", "patch_canvas_components", "{}");
        var fixture = new Fixture(List.of(AiMessage.from(call), ToolExecutionResultMessage.from(call, "saved")));
        fixture.mainOverflows = 1;
        fixture.summaryOverflows = 10;
        fixture.runtime.run("run", "1");
        assertEquals("AGENT_CONTEXT_TOO_LARGE", fixture.failureCode);
        assertEquals(1, fixture.mainRequests.size());
        assertEquals(1, fixture.summaryRequests.size());
        assertEquals(2L, fixture.usage.get("modelCalls"));
        assertEquals(fixture.context.checkpointStateJson(), fixture.checkpoints.get(fixture.checkpoints.size() - 1));
        assertFalse(fixture.events.contains("agent.context_compaction.completed"));
    }

    @Test void manualCompactionUsesBoundedInputAndDoesNotMakeAMainRequest() {
        var call = new ToolExecutionRequest("read", "read_workspace_file", "{}");
        var full = ToolExecutionResultMessage.from(call, "HEAD" + "文件内容".repeat(20_000) + "TAIL");
        var fixture = new Fixture(List.of(UserMessage.from("继续"), AiMessage.from(call), full));
        fixture.context.context().put("compact", true);
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed, fixture.failureMessage);
        assertTrue(fixture.mainRequests.isEmpty());
        assertEquals(1, fixture.summaryRequests.size());
        assertTrue(AiAgentContextHistory.toolBytes(fixture.summaryRequests.get(0).messages()) <= 2_048);
        assertTrue(new MessageCodec().messagesFromJson(fixture.checkpoints.get(0)).contains(full));
        assertEquals(1L, fixture.usage.get("compactionCount"));
    }

    @Test void resumedOversizedOutputIsBoundedForTheMainRequestButIntactAtCheckpoint() {
        var call = new ToolExecutionRequest("read", "read_workspace_file", "{}");
        var full = ToolExecutionResultMessage.from(call, "HEAD" + "中文😀".repeat(15_000) + "TAIL");
        var fixture = new Fixture(List.of(UserMessage.from("继续"), AiMessage.from(call), full));
        fixture.runtime.run("run", "1");
        assertTrue(fixture.completed, fixture.failureMessage);
        assertTrue(fixture.summaryRequests.isEmpty());
        var active = fixture.mainRequests.get(0).messages();
        assertTrue(AiAgentContextHistory.toolBytes(active) <= 2_048);
        var text = ((ToolExecutionResultMessage) active.get(3)).text();
        assertTrue(text.contains("HEAD") && text.contains("TAIL"));
        assertTrue(new MessageCodec().messagesFromJson(fixture.checkpoints.get(fixture.checkpoints.size()-1)).contains(full));
    }

    @Test void deepSeekCompactsToolHistoryAndContinuesThroughTheRealModelClient() throws Exception {
        var call = new ToolExecutionRequest("write-1", "write_canvas_artifact", "{}");
        var fixture = new Fixture(List.of(UserMessage.from("创建标题"), AiMessage.from(call),
                ToolExecutionResultMessage.from(call, "saved")), "deepseek", "deepseek-v4-flash", 512L);

        var requests = new CopyOnWriteArrayList<JsonNode>();
        var json = new ObjectMapper();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/chat/completions", exchange -> {
            var body = json.readTree(exchange.getRequestBody());
            requests.add(body);
            boolean stream = body.path("stream").asBoolean();
            if (requests.size() == 1) {
                byte[] error = "{\"error\":{\"message\":\"maximum context length exceeded\",\"code\":\"context_length_exceeded\"}}".getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(400, error.length);
                try (var out = exchange.getResponseBody()) { out.write(error); }
                return;
            }
            String response = stream ? """
                    data: {"id":"r","model":"demo","choices":[{"index":0,"delta":{"role":"assistant","content":"done"},"finish_reason":"stop"}]}

                    data: [DONE]

                    """ : """
                    {"id":"s","model":"demo","choices":[{"index":0,"message":{"role":"assistant","content":"summary"},"finish_reason":"stop"}]}
                    """;
            var bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", stream ? "text/event-stream" : "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var out = exchange.getResponseBody()) { out.write(bytes); }
        });
        server.start();
        try {
            fixture.model.setBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
            ReflectionTestUtils.setField(fixture.runtime, "modelClient", new ModelClient());
            fixture.runtime.run("run", "1");
            assertTrue(fixture.completed, fixture.failureCode);
            assertTrue(fixture.events.contains("agent.context_compaction.completed"));
            assertEquals(3, requests.size());
            var summary = requests.get(1);
            assertFalse(summary.path("stream").asBoolean());
            assertTrue(summary.path("tools").isEmpty());
            assertTrue(summary.at("/messages/2/reasoning_content").isTextual());
            assertEquals("write-1", summary.at("/messages/3/tool_call_id").asText());
            assertTrue(requests.get(2).path("stream").asBoolean());
            assertTrue(requests.get(2).path("messages").toString().contains("summary"));
        } finally {
            server.stop(0);
        }
    }

    @Test void successfulCompactionRestartsTheCycleAcrossCheckpointResume() {
        var first = new Fixture(List.of(UserMessage.from("创建标题"), AiMessage.from("旧分析".repeat(6_500))));
        first.executionUsage.put("totalTokens", 14_400L);
        first.runtime.run("run", "1");
        assertTrue(first.completed);
        assertEquals(1, first.summaryRequests.size());
        var checkpoint = new MessageCodec().messagesFromJson(first.checkpoints.get(first.checkpoints.size() - 1));
        var resumed = new Fixture(checkpoint);
        resumed.executionUsage.putAll(first.usage);
        resumed.runtime.run("run", "1");
        assertTrue(resumed.completed);
        assertTrue(resumed.summaryRequests.isEmpty());
        assertEquals(1L, resumed.usage.get("compactionCount"));
        assertEquals(first.usage.get("_compactionTokenBaseline"), resumed.usage.get("_compactionTokenBaseline"));

        var extended = new ArrayList<>(checkpoint);
        extended.add(AiMessage.from("另一段".repeat(6_500)));
        var nextCycle = new Fixture(extended);
        nextCycle.executionUsage.putAll(resumed.usage);
        nextCycle.executionUsage.put("totalTokens", AiAgentBudget.number(resumed.usage, "_compactionTokenBaseline") + 14_400);
        nextCycle.runtime.run("run", "1");
        assertTrue(nextCycle.completed);
        assertEquals(1, nextCycle.summaryRequests.size());
        assertEquals(2L, nextCycle.usage.get("compactionCount"));
    }

    @Test void failedWindowSummaryDoesNotAdvanceThePersistedBaseline() {
        var fixture = new Fixture(List.of(UserMessage.from("继续创建标题"), AiMessage.from("旧分析".repeat(6_500))));
        fixture.executionUsage.put("totalTokens", 15_400L);
        fixture.executionUsage.put("_compactionTokenBaseline", 1_000L);
        fixture.summaryFailure = true;
        fixture.runtime.run("run", "1");
        assertEquals("AGENT_RUNTIME_ERROR", fixture.failureCode);
        assertEquals(1, fixture.summaryRequests.size());
        assertTrue(fixture.mainRequests.isEmpty());
        assertEquals(1_000L, fixture.usage.get("_compactionTokenBaseline"));
        assertEquals(15_400L, fixture.usage.get("totalTokens"));
        assertFalse(fixture.events.contains("agent.context_compaction.completed"));
    }

    private static final class Fixture extends AiAgentService {
        final AiAgentRuntime runtime = new AiAgentRuntime();
        final AiModelPO model = new AiModelPO();
        final List<ChatRequest> summaryRequests = new ArrayList<>();
        final List<ChatRequest> mainRequests = new ArrayList<>();
        final List<String> checkpoints = new ArrayList<>();
        final List<String> events = new ArrayList<>();
        final Map<String, Object> executionUsage = new LinkedHashMap<>();
        final AgentExecutionContext context;
        final AiAgentRuntimeSettingsService.RuntimeSettings settings;
        List<OperationView> receipts = List.of();
        List<Map<String, Object>> attachments = List.of();
        Map<String, Object> usage = Map.of();
        Map<?, ?> completedUsage = Map.of();
        TokenUsage mainUsage = new TokenUsage(100, 10);
        int summaryOverflows, mainOverflows;
        boolean summaryFailure;
        boolean completed;
        String failureCode, failureMessage;

        Fixture(List<ChatMessage> messages) {
            this(messages, "custom", "custom-model", 512L);
        }

        Fixture(List<ChatMessage> messages, String provider, String runtimeModelId, Long maxTokens) {
            this(messages, provider, runtimeModelId, maxTokens, true);
        }

        Fixture(List<ChatMessage> messages, String provider, String runtimeModelId, Long maxTokens, boolean currentCheckpoint) {
            List<ChatMessage> checkpoint = new ArrayList<>(messages);
            if (currentCheckpoint) {
                int systemIndex = -1;
                for (int i = 0; i < checkpoint.size(); i++) if (checkpoint.get(i) instanceof SystemMessage) { systemIndex = i; break; }
                if (systemIndex < 0) checkpoint.add(0, SystemMessage.from(AiAgentContextHistory.FULL_HISTORY_MARKER));
                else {
                    SystemMessage system = (SystemMessage) checkpoint.get(systemIndex);
                    if (!system.text().contains(AiAgentContextHistory.FULL_HISTORY_MARKER))
                        checkpoint.set(systemIndex, SystemMessage.from(system.text() + "\n" + AiAgentContextHistory.FULL_HISTORY_MARKER));
                }
            }
            settings = new AiAgentRuntimeSettingsService.RuntimeSettings(new AiAgentRuntimeSettingsService.ModelRequest(6),
                    new AiAgentRuntimeSettingsService.Context(8_192, 90, 512, 2_048, 512, 512),
                    AiAgentRuntimeSettingsService.RuntimeSettings.defaults().execution());
            context = new AgentExecutionContext("thread", "10", "turn", "run", "1", "用户目标",
                    new HashMap<>(Map.of("modelConfigId", "1", "runtimeModelId", runtimeModelId,
                            "executionLimits", AiAgentBudget.limits(settings.execution()),
                            "executionUsage", executionUsage)), Map.of(), Map.of(),
                    new MessageCodec().messagesToJson(checkpoint), null, 0);
            model.setId(1L); model.setUserId(1L); model.setEnabled(1); model.setName("custom-model");
            model.setProvider(provider); model.setMaxTokens(maxTokens); model.setApiKey("stub");
            if ("custom".equals(provider)) {
                model.setVariantsJson(com.alibaba.fastjson2.JSON.toJSONString(List.of(
                        new com.zsq.datavisoolservice.model.dto.AiModelVariant(runtimeModelId, runtimeModelId,
                                true, 16_000, maxTokens, null, true, true, false, true, false, null, null, null))));
            }
            var mapper = (AiModelMapper) Proxy.newProxyInstance(AiModelMapper.class.getClassLoader(), new Class<?>[]{AiModelMapper.class},
                    (proxy, method, args) -> {
                        if (method.getName().equals("selectById")) return model;
                        throw new UnsupportedOperationException(method.getName());
                    });
            ReflectionTestUtils.setField(runtime, "aiModelMapper", mapper);
            ReflectionTestUtils.setField(runtime, "agentService", this);
            ReflectionTestUtils.setField(runtime, "runtimeSettingsService", new AiAgentRuntimeSettingsService() {
                @Override public RuntimeSettings load(Long userId) {
                    assertEquals(Long.valueOf(1L), userId);
                    return settings;
                }
            });
            ReflectionTestUtils.setField(runtime, "toolCatalog", new AiAgentToolCatalog(null, null) {
                @Override public List<ToolSpecification> specifications() { return List.of(); }
            });
            ReflectionTestUtils.setField(runtime, "modelClient", new ModelClient() {
                @Override public ChatResponse request(ModelConfig config, ChatRequest request, java.time.Duration timeout,
                                                      java.util.function.BooleanSupplier cancelled, Events stream, int retries) {
                    assertEquals(2, retries);
                    if (stream == null) {
                        summaryRequests.add(request);
                        if (summaryOverflows-- > 0) throw new ModelClient.WindowExceeded(null);
                        if (summaryFailure) throw new IllegalStateException("summary failed");
                        return new ChatResponse(AiMessage.from("事实摘要"), new TokenUsage(200, 20), "stop", "test", null);
                    }
                    mainRequests.add(request);
                    if (mainOverflows-- > 0) throw new ModelClient.WindowExceeded(null);
                    return new ChatResponse(AiMessage.from("已完成"), mainUsage, "stop", "test", null);
                }
            });
        }
        @Override public AgentExecutionContext executionContext(String runId, String userId) { return context; }
        @Override public boolean claimRun(AgentExecutionContext context, String workerId, long leaseMillis) { return true; }
        @Override public void renewRunLease(AgentExecutionContext context, String workerId, long leaseMillis) {}
        @Override public boolean isCancelRequested(String runId) { return false; }
        @Override public List<Map<String, Object>> inputAttachments(AgentExecutionContext context) { return attachments; }
        @Override public List<OperationView> contextOperationReceipts(AgentExecutionContext context) { return receipts; }
        @Override public List<SteerMessage> steerMessagesAfter(AgentExecutionContext context, long version) { return List.of(); }
        @Override public void saveCheckpoint(AgentExecutionContext context, String stateJson, long revision) { checkpoints.add(stateJson); }
        @Override public void saveUsage(AgentExecutionContext context, Map<String, Object> usage) { this.usage = usage; }
        @Override public void appendEvent(String threadId, String turnId, String runId, String type, Map<String, Object> payload) {
            events.add(type);
            if ("agent.model_call.completed".equals(type)) completedUsage = (Map<?, ?>) payload.get("usage");
        }
        @Override public ItemView appendAssistantMessage(AgentExecutionContext c, String id, String text) {
            return new ItemView(id, c.threadId(), c.turnId(), "assistant_message", Map.of("text",text), 2L, 1L);
        }
        @Override public void markSteersConsumed(AgentExecutionContext context, long version) {}
        @Override public void markRunVerifying(AgentExecutionContext context) {}
        @Override public CompletionCheck checkCompletion(AgentExecutionContext context) { return new CompletionCheck(true, "完成"); }
        @Override public void markRunCompleted(AgentExecutionContext context) { completed = true; }
        @Override public void markRunFailed(AgentExecutionContext context, String code, String message) {
            failureCode = code;
            failureMessage = message;
        }
    }
}
