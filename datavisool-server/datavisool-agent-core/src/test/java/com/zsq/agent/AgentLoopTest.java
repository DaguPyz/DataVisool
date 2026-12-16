package com.zsq.agent;

import org.junit.jupiter.api.Test;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import static org.junit.jupiter.api.Assertions.*;

class AgentLoopTest {
    private static class Run implements AgentLoop.Tools<String,String>, AgentLoop.Store {
        final List<String> results = new ArrayList<>();
        int saves, rounds;
        AgentLoop.State state = AgentLoop.State.RUNNING;
        public AgentLoop.State state() { return state; }
        public boolean drainInput() { return false; }
        public void checkpoint() { saves++; }
        public void waiting() { state = AgentLoop.State.WAITING; }
        public boolean complete() { return true; }
        public void reserve(List<String> calls) { assertTrue(saves>0); }
        public AgentLoop.Access access(String name) {
            return switch (name) {
                case "deny" -> AgentLoop.Access.DENIED;
                case "ask" -> AgentLoop.Access.BARRIER;
                case "write" -> AgentLoop.Access.SERIAL;
                default -> AgentLoop.Access.PARALLEL_READ;
            };
        }
        public String execute(String call) { assertNotEquals("deny",call); return call+"-result"; }
        public String denied(String call) { return "denied"; }
        public boolean accept(String call,String result) {results.add(result); return call.equals("ask");}
        public void defer(List<String> rest) {rest.forEach(call -> results.add("deferred-"+call));}
    }
    @Test void realLoopUsesOrderedReceiptsAndSerializesWrites() {
        var ready = new CountDownLatch(2);
        var run = new Run() {
            public String execute(String call) {
                if (call.startsWith("read")) {
                    ready.countDown();
                    try { assertTrue(ready.await(5, TimeUnit.SECONDS)); } catch(InterruptedException e) { fail(e); }
                }
                if (call.equals("write")) assertEquals(2,results.size());
                return super.execute(call);
            }
        };
        var loop = new AgentLoop<String,String>(step -> {
            if (step==1) return List.of("read1","read2","write","deny");
            assertEquals(List.of("read1-result","read2-result","write-result","denied"),run.results);
            return List.of();
        },run,run);
        assertEquals(AgentLoop.State.COMPLETED,loop.runTurn());
    }
    @Test void waitsForApprovalWithoutExecutingLaterSteps() {
        var run = new Run();
        var loop = new AgentLoop<String,String>(step->List.of("ask","write"),run,run);
        assertEquals(AgentLoop.State.WAITING,loop.runTurn());
        assertEquals(List.of("ask-result","deferred-write"),run.results);
        assertTrue(run.saves>=2);
    }
    @Test void steeringAtFinalReplyForcesAnotherSampleAndPauseStopsExecution() {
        var run = new Run() {
            int drains;
            public boolean drainInput(){return ++drains==2;}
        };
        var loop = new AgentLoop<String,String>(step->{
            if (++run.rounds == 2) run.state = AgentLoop.State.PAUSED;
            return List.of();
        },run,run);
        assertEquals(AgentLoop.State.PAUSED,loop.runTurn());
        assertEquals(2,run.rounds);
    }
    @Test void currentMemoryIsNeverPartOfStoredHistoryAndToolGroupsStayTogether() {
        var memory = new AtomicReference<>("中文");
        var storage = new AgentContext.Storage(){
            public String userMemory(String id) { return memory.get(); }
            public String projectMemory(String id) { return id.equals("A")?"蓝色":null; }
        };
        assertTrue(AgentContext.memory(storage,"u","A").contains("中文"));
        memory.set(null);
        assertTrue(AgentContext.memory(storage,"u","B").isEmpty());
        var window = new AgentContext.Window(100000,8000,80,40);
        assertTrue(window.shouldCompact(80000));
        assertFalse(window.shouldCompact(79999));
        assertEquals(40000,window.targetTokens());
        var groups = List.of(List.of("user"),List.of("call","result"),List.of("reply"));
        assertEquals(groups,AgentContext.chunks(groups,2,g -> (long)g.size(), g->"short"));
    }
    @Test void extensionsCanBeWithdrawnAndChildContextsAreIndependent() throws Exception {
        var ext = new AgentExtensions();
        var events = new ArrayList<String>();
        var schema = Map.<String,Object>of("type","object","required", List.of("id"),
                "properties",Map.of("id", Map.of("type","integer")),"additionalProperties",false);
        var tool = new AgentExtensions.Tool("lookup","read","backend","read",schema);
        var scope = new AgentExtensions.Scope("u","p","t","v","c");
        var mcp = new AgentExtensions.Mcp() {
            public List<AgentExtensions.Tool> listTools() {return List.of(tool);}
            public String callTool(AgentExtensions.Scope actor,String name,Map<String,Object> args) {return actor.project()+args.get("id");}
        };
        try (var hook=ext.hook((event,id)->events.add(event)); var skill=ext.skill("s","plan"); var connection=ext.connect(mcp)) {
            ext.emit("started","t");
            assertEquals("plan",ext.instructions(List.of("s")));
            assertEquals("p1",ext.call(scope,tool,Map.of("id",1),true));
            assertThrows(IllegalArgumentException.class,()->ext.call(scope,tool,Map.of("id","1"),true));
            assertThrows(IllegalArgumentException.class,()->ext.connect(mcp));
        }
        ext.emit("finished","t");
        assertEquals(List.of("started"),events);
        assertTrue(ext.instructions(List.of("s")).isEmpty());
        assertThrows(SecurityException.class,()->ext.call(scope,tool,Map.of("id",1),true));
        assertEquals(List.of("a!","b!"),ext.delegate(List.of("a","b"),child -> {
            child.context().add("!");
            return String.join("",child.context().messages());
        }));
    }
}
