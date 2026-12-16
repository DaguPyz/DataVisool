/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.impl.ai;

import com.zsq.model.*;
import com.zsq.model.Messages.*;

import com.alibaba.fastjson2.JSON;
import com.zsq.datavisoolservice.model.po.AiAgentEventPO;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import static org.junit.jupiter.api.Assertions.*;

class AiAgentDebugTraceTest {
    private final AiAgentService.AgentExecutionContext context = new AiAgentService.AgentExecutionContext(
            "thread", "project", "turn", "run", "1", "hello", Map.of(), Map.of(), Map.of(), null, null, 0);

    @Test void keepsExactTextThinkingCallsAndSchemasWithoutKeysImagesOrMutatingInput() {
        var records = new ArrayList<Map<String,Object>>();
        var trace = new AiAgentDebugTrace(context, records::add);
        var call = ToolExecutionRequest.builder().id("call").name("read").arguments("{\"apiKey\":\"private-key\",\"path\":\"a.txt\"}").build();
        var messages = List.<ChatMessage>of(SystemMessage.from("规则"), UserMessage.from(List.of(TextContent.from("hello"), ImageContent.from("private-image", "image/png"))),
                new AiMessage("reply", "provider analysis", List.of(call), Map.of()),
                ToolExecutionResultMessage.from(call, "{\"password\":\"private-password\",\"content\":\"value\"}"));
        var request = new ChatRequest(messages, List.of(new ToolSpecification("read", "read file", Map.of("type", "object"))), 50, false);
        String id = trace.modelStarted(request, new ModelConfig("custom", "url", "private-model-key", "test", .5, 100L, 16000L, true, true, true, false, true), 1, "main", "streaming");
        String output = JSON.toJSONString(records);
        assertFalse(output.contains("private-key")); assertFalse(output.contains("private-image"));
        assertFalse(output.contains("private-password")); assertFalse(output.contains("private-model-key"));
        assertTrue(output.contains("provider analysis")); assertTrue(output.contains("a.txt")); assertTrue(output.contains("read file"));
        assertTrue(output.contains(id)); assertEquals(messages, request.messages()); assertTrue(call.arguments().contains("private-key"));
        var payload = JSON.parseObject(JSON.toJSONString(records.get(0))).getJSONObject("payload");
        assertEquals(50, payload.getJSONObject("parameters").getIntValue("maxOutputTokens"));
        assertEquals(4, payload.getJSONArray("messages").size());
    }

    @Test void disabledOrBrokenDebugSinkDoesNotChangeExecution() {
        var disabled = new AiAgentDebugTrace(context, null);
        disabled.record("test", () -> { fail("disabled trace must not serialize"); return Map.of(); });
        var broken = new AiAgentDebugTrace(context, record -> { throw new IllegalStateException("log failed"); });
        assertDoesNotThrow(() -> broken.record("test", () -> Map.of("text", "hello")));
    }

    @Test void segmentSequenceIsLocalAndProcessOrderSurvivesResume() {
        var records = new ArrayList<Map<String,Object>>();
        var first = new AiAgentDebugTrace(context, records::add);
        first.record("segment.started", () -> Map.of()); first.record("segment.ended", () -> Map.of());
        new AiAgentDebugTrace(context, records::add).record("segment.started", () -> Map.of());
        assertEquals(List.of(1L,2L,1L), records.stream().map(r -> r.get("sequence")).toList());
        assertNotEquals(records.get(0).get("segmentId"), records.get(2).get("segmentId"));
        assertTrue((long)records.get(2).get("processOrder") > (long)records.get(1).get("processOrder"));
    }

    @Test void frontendReceiptsAreLoggedOnlyAfterCommit() {
        try (var capture = new AiAgentTraceTestSupport()) {
            TransactionSynchronizationManager.initSynchronization();
            try {
                AiAgentDebugTrace.committedEvent(event("rolled-back"));
                assertTrue(capture.records.isEmpty());
                TransactionSynchronizationManager.getSynchronizations().forEach(s -> s.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
                assertTrue(capture.records.isEmpty());
            } finally { TransactionSynchronizationManager.clearSynchronization(); }
            TransactionSynchronizationManager.initSynchronization();
            try {
                AiAgentDebugTrace.committedEvent(event("committed"));
                assertTrue(capture.records.isEmpty());
                TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
                assertEquals(1, capture.records.size());
                assertEquals("committed", capture.records.get(0).getString("recordId"));
                assertEquals("op", capture.records.get(0).getJSONObject("payload").getString("operationId"));
            } finally { TransactionSynchronizationManager.clearSynchronization(); }
        }
    }

    private AiAgentEventPO event(String id) {
        var event = new AiAgentEventPO(); event.setEventId(id); event.setThreadId("thread"); event.setTurnId("turn"); event.setRunId("run");
        event.setSequenceNo(10L); event.setCreatedAt(1L); event.setEventType("frontend.effect.completed");
        event.setPayloadJson("{\"operationId\":\"op\",\"toolCallId\":\"call\",\"status\":\"applied\"}"); return event;
    }
}
