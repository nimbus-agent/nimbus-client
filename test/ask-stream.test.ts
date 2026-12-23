import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createAskStream } from "../src/ask-stream.ts";
import { DEFAULT_STREAM_ID, originalFetch, startAndDrain } from "./_ask-stream.ts";
import { asIpc, FakeIpc } from "./_fake-ipc.ts";

let ipc: FakeIpc;

beforeEach(() => {
  ipc = new FakeIpc();
  ipc.setResponse("engine.askStream", { streamId: DEFAULT_STREAM_ID });
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("askStream", () => {
  test("yields token then done events in order", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "hi" });
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: " there" });
    ipc.emit("engine.streamDone", {
      streamId: "stream-1",
      meta: { reply: "hi there", sessionId: "sess-1" },
    });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["token", "token", "done"]);
    expect(events[0]).toMatchObject({ type: "token", text: "hi" });
    expect(events[2]).toMatchObject({ type: "done", sessionId: "sess-1" });
  });

  test("ignores notifications for a different streamId", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamToken", { streamId: "stream-OTHER", text: "nope" });
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "yes" });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events).toHaveLength(2);
    expect((events[0] as { text: string }).text).toBe("yes");
  });

  test("error event terminates iterator", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamError", {
      streamId: "stream-1",
      code: "boom",
      error: "bad",
    });
    await drain;
    expect(events).toEqual([{ type: "error", code: "boom", message: "bad" }]);
  });

  test("cancel() calls engine.cancelStream and terminates iterator", async () => {
    const { handle, drain } = await startAndDrain(ipc);
    await handle.cancel();
    await drain;
    const cancelCall = ipc.calls.find((c) => c.method === "engine.cancelStream");
    expect(cancelCall).toBeDefined();
    expect(cancelCall?.params).toMatchObject({ streamId: "stream-1" });
  });

  test("subTaskProgress and hitlBatch events flow through", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("agent.subTaskProgress", {
      streamId: "stream-1",
      subTaskId: "st1",
      status: "running",
      progress: 0.5,
    });
    ipc.emit("agent.hitlBatch", {
      streamId: "stream-1",
      requestId: "r1",
      prompt: "Approve?",
    });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["subTaskProgress", "hitlBatch", "done"]);
  });

  // ── matchesStream false arms ───────────────────────────────────────────────

  test("ignores token notification when params is null", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamToken", null);
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    // null fails matchesStream, so only the done event lands
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("ignores token notification when params is a non-object primitive", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamToken", "not-an-object");
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("ignores token notification when streamId is missing from params", async () => {
    const { events, drain } = await startAndDrain(ipc);
    // streamId is missing → matchesStream returns false
    ipc.emit("engine.streamToken", { text: "orphan" });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  // ── onToken: text not a string ────────────────────────────────────────────

  test("ignores token notification when text is not a string", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: 42 });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    // non-string text skips push; only done lands
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  // ── onDone: meta absent / reply+sessionId fallback ────────────────────────

  test("done event uses empty-string defaults when meta is absent", async () => {
    const { events, drain } = await startAndDrain(ipc);
    // no meta field → meta ?? {} → reply="" sessionId=""
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    const done = events.find((e) => e.type === "done") as
      | { type: "done"; reply: string; sessionId: string }
      | undefined;
    expect(done?.reply).toBe("");
    expect(done?.sessionId).toBe("");
  });

  test("done event uses empty-string defaults when reply/sessionId are non-strings", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamDone", {
      streamId: "stream-1",
      meta: { reply: 123, sessionId: true },
    });
    await drain;
    const done = events.find((e) => e.type === "done") as
      | { type: "done"; reply: string; sessionId: string }
      | undefined;
    expect(done?.reply).toBe("");
    expect(done?.sessionId).toBe("");
  });

  // ── onError: code/error fallback defaults ─────────────────────────────────

  test("error event uses default code when code is absent", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamError", { streamId: "stream-1", error: "oops" });
    await drain;
    const err = events[0] as { type: "error"; code: string; message: string };
    expect(err.code).toBe("stream_error");
    expect(err.message).toBe("oops");
  });

  test("error event uses default message when error field is absent", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamError", { streamId: "stream-1", code: "e42" });
    await drain;
    const err = events[0] as { type: "error"; code: string; message: string };
    expect(err.code).toBe("e42");
    expect(err.message).toBe("Stream error");
  });

  test("error event uses both defaults when code and error fields are absent", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamError", { streamId: "stream-1" });
    await drain;
    const err = events[0] as { type: "error"; code: string; message: string };
    expect(err.code).toBe("stream_error");
    expect(err.message).toBe("Stream error");
  });

  // ── onSubTask: missing required fields / progress absent ──────────────────

  test("subTaskProgress ignored when subTaskId is missing", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("agent.subTaskProgress", {
      streamId: "stream-1",
      status: "running",
    });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("subTaskProgress ignored when status is not a string", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("agent.subTaskProgress", {
      streamId: "stream-1",
      subTaskId: "t1",
      status: 99,
    });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("subTaskProgress without progress field omits optional progress", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("agent.subTaskProgress", {
      streamId: "stream-1",
      subTaskId: "t2",
      status: "pending",
      // no progress field → takes the else branch (no progress property)
    });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    const subEv = events[0] as {
      type: "subTaskProgress";
      subTaskId: string;
      status: string;
      progress?: number;
    };
    expect(subEv.type).toBe("subTaskProgress");
    expect(subEv.subTaskId).toBe("t2");
    expect(subEv.status).toBe("pending");
    expect(subEv.progress).toBeUndefined();
  });

  // ── onHitl: missing required fields / details present ────────────────────

  test("hitlBatch ignored when requestId is missing", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("agent.hitlBatch", {
      streamId: "stream-1",
      prompt: "Approve?",
    });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("hitlBatch ignored when prompt is not a string", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("agent.hitlBatch", {
      streamId: "stream-1",
      requestId: "r1",
      prompt: 42,
    });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("hitlBatch carries details when present", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("agent.hitlBatch", {
      streamId: "stream-1",
      requestId: "r2",
      prompt: "Deploy?",
      details: { target: "prod" },
    });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    const hitl = events[0] as {
      type: "hitlBatch";
      requestId: string;
      prompt: string;
      details?: unknown;
    };
    expect(hitl.type).toBe("hitlBatch");
    expect(hitl.requestId).toBe("r2");
    expect(hitl.details).toEqual({ target: "prod" });
  });

  // ── consent.request: the Gateway's own prompt ────────────────────────────

  test("a consent.request naming this stream pauses it, and the answer goes on", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("consent.request", {
      streamId: "stream-1",
      requestId: "r1",
      prompt: "Post to Slack?",
      details: { channel: "#ops" },
      actionType: "slack.post",
      confirmText: "slack/post #ops",
    });
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "sent" });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events[0]).toEqual({
      type: "hitlBatch",
      requestId: "r1",
      prompt: "Post to Slack?",
      details: { channel: "#ops" },
    });
    expect(events.map((e) => e.type)).toEqual(["hitlBatch", "token", "done"]);
  });

  test("a consent.request for another stream, or naming none, is not this stream's", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("consent.request", { streamId: "stream-2", requestId: "r1", prompt: "p" });
    ipc.emit("consent.request", { requestId: "r2", prompt: "p" });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("a consent.request that beats the engine.askStream reply is not lost", async () => {
    const handle = createAskStream(asIpc(ipc), "hi");
    ipc.emit("consent.request", { streamId: "stream-1", requestId: "r1", prompt: "p" });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    const types: string[] = [];
    for await (const ev of handle) types.push(ev.type);
    expect(types).toEqual(["hitlBatch", "done"]);
  });
});
