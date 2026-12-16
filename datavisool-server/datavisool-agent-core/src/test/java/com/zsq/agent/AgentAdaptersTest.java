package com.zsq.agent;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AgentAdaptersTest {
    @Test void compactionRetainsWholeGroupsAndRespectsReservedOutput() {
        var groups = List.of(new AgentContext.Group<>(List.of("task"), true),
                new AgentContext.Group<>(List.of("old request","old result"), false),
                new AgentContext.Group<>(List.of("request","result"), true));
        var compact = AgentContext.retainNewest(new AgentContext.Window(10,2,80,40), groups,
                0, 100, List::size, List::size);
        assertEquals(List.of("task","request","result"),compact.orElseThrow());
        var tight = new AgentContext.Window(5,2,80,40);
        assertEquals(3, AgentContext.retainNewest(tight, groups, 0, 100, List::size, List::size).orElseThrow().size());
        assertTrue(AgentContext.retainNewest(tight, groups, 1, 100, List::size, List::size).isEmpty());
    }

    @Test void pinsConsumeSpaceFirstAndOptionalGroupsAreTakenNewestFirst() {
        var groups = List.of(new AgentContext.Group<>(List.of("user"), true),
                new AgentContext.Group<>(List.of("a", "A"), false),
                new AgentContext.Group<>(List.of("b", "B"), false),
                new AgentContext.Group<>(List.of("write", "receipt"), true));
        var active = AgentContext.retainNewest(new AgentContext.Window(100, 10, 80, 40), groups,
                0, 4, List::size, g -> g.size() == 1 ? 0 : g.size());
        assertEquals(List.of("user", "b", "B", "write", "receipt"), active.orElseThrow());
        var attempts = new ArrayList<List<String>>();
        assertEquals(3, AgentContext.retryOnOverflow(groups, messages -> {
            attempts.add(messages);
            return messages.size() <= 3 ? Optional.of(messages.size()) : Optional.empty();
        }).orElseThrow());
        assertEquals(active.orElseThrow(), attempts.get(1));
        assertEquals(List.of("user", "write", "receipt"), attempts.get(2));
        assertTrue(AgentContext.retryOnOverflow(groups, messages -> Optional.empty()).isEmpty());
        assertThrows(IllegalStateException.class, () -> AgentContext.retryOnOverflow(groups, messages -> {
            throw new IllegalStateException("other failure");
        }));
    }

    @Test void utf8TruncationOnlyChangesTheLiveHistory() {
        var original = "开头" + "😀".repeat(90) + "尾部";
        var memory = new AgentContext<String>(List.of(original), text -> AgentContext.truncateMiddle(text, 20, "…"));
        memory.add(original);
        assertEquals(List.of(original, original), memory.checkpoint());
        assertEquals(List.of("开头…尾部", "开头…尾部"), memory.messages());
        assertEquals("开", AgentContext.truncateMiddle(original, 4, "…truncated…"));
        assertEquals("", AgentContext.truncateMiddle(original, 0, "…"));
        assertEquals("abc", AgentContext.truncateMiddle("abc", 3, "…"));
        memory.replace(List.of("summary"));
        assertEquals(List.of("summary"), memory.checkpoint());
    }

    @Test void branchesStopAtItemAndReplaySkipsTheLastCommittedTurn() {
        var history = List.of(List.of("question", "first"), List.of("next", "reply", "later"), List.of("last"));
        var fork = AgentSessions.fork(history, turn -> turn, "reply"::equals);
        assertEquals(2, fork.size());
        assertEquals(List.of("next", "reply"), fork.get(1).items());
        assertEquals(List.of(history.get(2)), AgentSessions.afterCheckpoint(history, history.get(1)::equals));
        assertThrows(IllegalArgumentException.class, () -> AgentSessions.afterCheckpoint(history, turn -> false));
        assertThrows(IllegalArgumentException.class, () -> AgentSessions.fork(history, turn -> turn, "absent"::equals));
    }

    @Test void budgetCannotBeResetByCheckpointOrSummary() {
        Map<String,Object> limits = Map.of("callBudgetEnabled", true, "tokenBudgetEnabled", true,
                "durationBudgetEnabled", false, "maxModelCalls", 1, "maxToolCalls", 2,
                "maxTotalTokens", 30, "maxWriteCalls", 1, "maxFrontendInteractions", 1);
        var budget = new AgentBudget(limits, Map.of());
        budget.reserveModelCall();
        budget.recordTool(true, true);
        budget.addTokens(15, 10);
        budget.compacted(15, 5);
        var resumed = new AgentBudget(limits, budget.persistedSnapshot());
        assertEquals(5L, resumed.snapshot().get("remainingTotalTokens"));
        assertThrows(AgentBudget.Exhausted.class, resumed::reserveModelCall);
        assertThrows(AgentBudget.Exhausted.class, () -> resumed.checkToolBatch(1, 1, 0));
        resumed.checkToolBatch(1, 0, 0);
        resumed.addTokens(3, 3);
        assertThrows(AgentBudget.Exhausted.class, resumed::checkTokens);
    }

    @Test void mcpFollowsCursorAndChecksScopeAndPermissionBeforeCall() throws Exception {
        var log = new ArrayList<String>();
        var actor = new AgentExtensions.Scope("user", "project", "thread", "turn", "call");
        var host = new McpTools.Connection() {
            public boolean authorize(AgentExtensions.Scope scope, AgentExtensions.Tool tool, Map<String,Object> args) {
                return actor.equals(scope) && "ok".equals(args.get("id"));
            }
            public Map<String,Object> request(String method, Map<String,Object> params) {
                log.add(method);
                if (method.equals("tools/call")) {
                    assertEquals(Map.of("name","edit","arguments",Map.of("id","ok")),params);
                    return Map.of("content","receipt");
                }
                assertEquals("tools/list",method);
                if (params.isEmpty()) return Map.of("tools", List.of(Map.of("name","hidden",
                        "inputSchema",Map.of("type","object"))), "nextCursor","next");
                assertEquals(Map.of("cursor","next"), params);
                return Map.of("tools",List.of(Map.of("name","edit","inputSchema",Map.of("type","object"))));
            }
        };
        var registry = new AgentExtensions();
        try (var registration = registry.connect(new McpTools(host, Map.of("edit","approval")))) {
            assertEquals(1,registry.tools().size());
            var tool = registry.tools().get(0);
            assertThrows(SecurityException.class, () -> registry.call(actor,tool,Map.of("id","ok"),true));
            assertThrows(SecurityException.class, () -> registry.call(actor,tool,Map.of("id","changed"),false));
            assertEquals("receipt",registry.call(actor,tool,Map.of("id","ok"),false));
        }
        assertTrue(registry.tools().isEmpty());
        assertEquals(List.of("tools/list","tools/list","tools/call"),log);
    }
}
