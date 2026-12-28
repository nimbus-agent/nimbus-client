// How a stream starts, is cancelled, breaks out and drains.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createAskStream } from "../src/ask-stream.ts";
import { pendingWaitsOf } from "../src/nimbus-client/core.ts";
import type { StreamEvent } from "../src/stream-events.ts";
import {
  DEFAULT_STREAM_ID,
  originalFetch,
  startAndBreakAfterFirstToken,
  startAndDrain,
} from "./_ask-stream.ts";
import { asIpc, FakeIpc, makeClient } from "./_fake-ipc.ts";
import { waitingClient, within } from "./_notification-waits.ts";
import { closeTestServers } from "./_socket-harness.ts";

let ipc: FakeIpc;

beforeEach(() => {
  ipc = new FakeIpc();
  ipc.setResponse("engine.askStream", { streamId: DEFAULT_STREAM_ID });
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("askStream", () => {
  test("a transport drop before the stream id signals reconnect once", async () => {
    const release = ipc.deferMethod("engine.askStream", { streamId: "s" });
    const stream = makeClient(ipc).askStream("hello");
    const iterator = stream[Symbol.asyncIterator]();
    const next = iterator.next();
    ipc.failMethod("engine.askStream", "IPC connection closed");
    ipc.emitClose(new Error("IPC connection closed"));
    release();
    expect((await within(next)).value).toEqual({
      type: "error",
      code: "transport_closed",
      message: "IPC connection closed",
    });
    expect((await within(iterator.next())).done).toBe(true);
  });

  test("a completed stream releases its client close registration before shutdown", async () => {
    const client = makeClient(ipc);
    const stream = client.askStream("hello");
    expect(pendingWaitsOf(client).size).toBe(1);
    ipc.emit("engine.streamDone", { streamId: DEFAULT_STREAM_ID });
    const iterator = stream[Symbol.asyncIterator]();
    expect((await within(iterator.next())).value.type).toBe("done");
    expect((await within(iterator.next())).done).toBe(true);
    expect(pendingWaitsOf(client).size).toBe(0);
  });

  for (const acknowledged of [true, false]) {
    test(`close ends the stream once with acknowledged=${String(acknowledged)}`, async () => {
      const { client, received, expectNoWaits } = await waitingClient(
        acknowledged ? { streamId: "s" } : undefined,
        acknowledged
          ? { method: "engine.streamToken", params: { streamId: "s", text: "partial" } }
          : undefined,
      );
      try {
        const stream = client.askStream("hello");
        const iterator = stream[Symbol.asyncIterator]();
        await within(received);
        if (acknowledged) {
          expect((await within(iterator.next())).value.type).toBe("token");
          expect(stream.streamId).toBe("s");
        }
        const next = iterator.next();
        await client.close();
        expect((await within(next)).value).toEqual({
          type: "error",
          code: "transport_closed",
          message: "IPC disconnected",
        });
        expect((await within(iterator.next())).done).toBe(true);
        expectNoWaits();
      } finally {
        await client.close();
        await closeTestServers();
      }
    });
  }

  // ── startPromise: transport/RPC rejection → stream_start_failed ───────────

  test("emits stream_start_failed error when engine.askStream rejects", async () => {
    ipc.failMethod("engine.askStream", "transport down");
    const handle = createAskStream(asIpc(ipc), "hello");
    const events: StreamEvent[] = [];
    for await (const ev of handle) events.push(ev);
    expect(events).toEqual([
      { type: "error", code: "stream_start_failed", message: "transport down" },
    ]);
  });

  test("a start rejection that is not an Error is reported by its string form", async () => {
    // `IPCClient` itself only ever rejects with an Error; the stream catches
    // `unknown`, and this pins what it reports for anything else.
    class RejectsWithAString extends FakeIpc {
      override async call(method: string, params: unknown): Promise<unknown> {
        this.calls.push({ method, params });
        throw "socket reset by peer";
      }
    }
    const handle = createAskStream(asIpc(new RejectsWithAString()), "hello");
    const events: StreamEvent[] = [];
    for await (const ev of handle) events.push(ev);
    expect(events).toEqual([
      { type: "error", code: "stream_start_failed", message: "socket reset by peer" },
    ]);
  });

  test("breaking out after a failed start sends no cancelStream: there is no stream to cancel", async () => {
    // The failed start is the first event a consumer sees, before any streamId
    // exists, so a consumer that stops reading there runs return() with none.
    ipc.failMethod("engine.askStream", "transport down");
    const handle = createAskStream(asIpc(ipc), "hello");
    const events: StreamEvent[] = [];
    for await (const ev of handle) {
      events.push(ev);
      break;
    }
    expect(events).toEqual([
      { type: "error", code: "stream_start_failed", message: "transport down" },
    ]);
    expect(ipc.calls.map((c) => c.method)).toEqual(["engine.askStream"]);
  });

  // ── early notifications (before streamId resolves) are replayed ───────────

  test("tokens emitted before the streamId resolves are buffered and replayed", async () => {
    const resolveAskStream = ipc.deferMethod("engine.askStream", { streamId: "s-race" });

    const handle = createAskStream(asIpc(ipc), "hello");
    const events: StreamEvent[] = [];
    const drain = (async () => {
      for await (const ev of handle) events.push(ev);
    })();

    // Notifications arrive BEFORE engine.askStream has resolved the streamId.
    ipc.emit("engine.streamToken", { streamId: "s-race", text: "early" });
    ipc.emit("engine.streamDone", { streamId: "s-race" });

    // Now the RPC resolves; the buffered events must replay in order.
    resolveAskStream();
    await drain;

    expect(events.map((e) => e.type)).toEqual(["token", "done"]);
    expect((events[0] as { text: string }).text).toBe("early");
  });

  // ── iterator return() cancels the gateway stream ──────────────────────────

  test("breaking out of for-await sends engine.cancelStream to the gateway", async () => {
    await startAndBreakAfterFirstToken(ipc);

    const cancelCall = ipc.calls.find((c) => c.method === "engine.cancelStream");
    expect(cancelCall).toBeDefined();
    expect(cancelCall?.params).toMatchObject({ streamId: "stream-1" });
  });

  // ── startPromise: no_stream_id error branch ───────────────────────────────

  test("emits error and finishes when gateway returns no streamId", async () => {
    // streamId field absent → typeof sid !== "string"
    ipc.setResponse("engine.askStream", {});
    const handle = createAskStream(asIpc(ipc), "hello");
    const events: StreamEvent[] = [];
    for await (const ev of handle) events.push(ev);
    expect(events).toEqual([
      { type: "error", code: "no_stream_id", message: "Gateway returned no streamId" },
    ]);
  });

  test("emits error and finishes when gateway returns null", async () => {
    ipc.setResponse("engine.askStream", null);
    const handle = createAskStream(asIpc(ipc), "hello");
    const events: StreamEvent[] = [];
    for await (const ev of handle) events.push(ev);
    expect(events).toEqual([
      { type: "error", code: "no_stream_id", message: "Gateway returned no streamId" },
    ]);
  });

  // ── opts.sessionId / opts.agent forwarded in params ───────────────────────

  test("forwards sessionId and agent options to engine.askStream call", async () => {
    const { drain } = await startAndDrain(ipc, { sessionId: "s42", agent: "myAgent" });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    const askCall = ipc.calls.find((c) => c.method === "engine.askStream");
    expect(askCall?.params).toMatchObject({ sessionId: "s42", agent: "myAgent" });
  });

  // ── cancel() before streamId resolves ─────────────────────────────────────

  test("cancel() before streamId resolves sets cancelled flag and sends cancelStream after resolve", async () => {
    // Hold engine.askStream in flight until after cancel() has been called.
    const resolveAskStream = ipc.deferMethod("engine.askStream", { streamId: "stream-delayed" });

    const handle = createAskStream(asIpc(ipc), "hello");
    const events: StreamEvent[] = [];
    const drain = (async () => {
      for await (const ev of handle) events.push(ev);
    })();

    // Cancel before askStream resolves (cancelled=true, streamIdResolved=undefined)
    await handle.cancel();

    // Now resolve the askStream call → should trigger the cancelled branch
    resolveAskStream();
    await Promise.resolve();
    await Promise.resolve();
    await drain;

    const cancelCall = ipc.calls.find((c) => c.method === "engine.cancelStream");
    expect(cancelCall).toBeDefined();
    expect(cancelCall?.params).toMatchObject({ streamId: "stream-delayed" });
  });

  // ── cancel() when streamIdResolved is undefined ───────────────────────────

  test("cancel() before start resolves does not call cancelStream with undefined", async () => {
    const resolveAskStream = ipc.deferMethod("engine.askStream", { streamId: "s-late" });

    const handle = createAskStream(asIpc(ipc), "hello");
    // Cancel immediately (streamIdResolved is still undefined)
    await handle.cancel();

    // No cancelStream call should have been made yet (streamId not known)
    const cancelCalls = ipc.calls.filter((c) => c.method === "engine.cancelStream");
    expect(cancelCalls).toHaveLength(0);

    // Resolve the stream so the startPromise doesn't hang
    resolveAskStream();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

  // ── opts.signal: already aborted ──────────────────────────────────────────

  test("opts.signal already aborted → sends cancelStream immediately", async () => {
    const controller = new AbortController();
    controller.abort();

    const { drain } = await startAndDrain(ipc, { signal: controller.signal });
    await drain;

    const cancelCall = ipc.calls.find((c) => c.method === "engine.cancelStream");
    expect(cancelCall).toBeDefined();
    expect(cancelCall?.params).toMatchObject({ streamId: "stream-1" });
  });

  // ── opts.signal: abort fires after stream starts ───────────────────────────

  test("opts.signal abort event fires → sends cancelStream and terminates iterator", async () => {
    const controller = new AbortController();
    const { events, drain } = await startAndDrain(ipc, { signal: controller.signal });

    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "before" });
    // Abort while stream is running
    controller.abort();
    await Promise.resolve();
    await Promise.resolve();
    await drain;

    // token "before" was already pushed; then finish() was called by the abort handler
    expect(events.some((e) => e.type === "token")).toBe(true);
    const cancelCall = ipc.calls.find((c) => c.method === "engine.cancelStream");
    expect(cancelCall).toBeDefined();
  });

  // ── iterator return() / early break ───────────────────────────────────────

  test("break from for-await calls iterator return() and cleans up", async () => {
    // Breaking after the first token invokes the iterator's return() method.
    const { events } = await startAndBreakAfterFirstToken(ipc);

    expect(events).toHaveLength(1);
    expect((events[0] as { text: string }).text).toBe("first");
  });

  // ── push() after done is a no-op ──────────────────────────────────────────

  test("notifications after stream is done are ignored", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;

    // These arrive after done=true — push() should be no-ops
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "ghost" });
    ipc.emit("engine.streamError", { streamId: "stream-1" });

    await Promise.resolve();
    // events should not grow after done
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  // ── finish() idempotence ───────────────────────────────────────────────────

  test("double finish() (cancel + streamError) is safe", async () => {
    const { handle, events, drain } = await startAndDrain(ipc);
    // Finish via error, then cancel — second finish() is a no-op
    ipc.emit("engine.streamError", { streamId: "stream-1", code: "e1", error: "e1msg" });
    await handle.cancel();
    await drain;
    // Only the error event should be present, not duplicated
    expect(events.filter((e) => e.type === "error")).toHaveLength(1);
  });

  // ── iterator next() after done (queue empty, done=true) ───────────────────

  test("calling next() after iterator is done returns done:true immediately", async () => {
    const handle = createAskStream(asIpc(ipc), "hello");
    await Promise.resolve();
    await Promise.resolve();

    const iter = handle[Symbol.asyncIterator]();

    // Terminate the stream by emitting done before pulling
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await Promise.resolve();
    await Promise.resolve();

    // Pull all remaining from queue
    let result = await iter.next();
    while (!result.done) {
      result = await iter.next();
    }
    expect(result.done).toBe(true);

    // Call next() again — should return done:true immediately (done=true, queue empty)
    const extra = await iter.next();
    expect(extra.done).toBe(true);
  });

  // ── queue.length > 0 path in next() ───────────────────────────────────────

  test("events queued before iterator polls are drained from queue", async () => {
    // Create the handle but do NOT start iterating yet
    const handle = createAskStream(asIpc(ipc), "hello");
    // Tick to let startPromise resolve and subscribe() register handlers
    await Promise.resolve();
    await Promise.resolve();

    // Emit events before the consumer starts polling
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "queued1" });
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "queued2" });
    ipc.emit("engine.streamDone", { streamId: "stream-1" });

    // Now collect — items should come straight from the queue
    const events: StreamEvent[] = [];
    for await (const ev of handle) events.push(ev);

    expect(events.map((e) => e.type)).toEqual(["token", "token", "done"]);
    expect((events[0] as { text: string }).text).toBe("queued1");
  });

  // ── streamId getter ────────────────────────────────────────────────────────

  test("streamId getter returns empty string before resolve and correct id after", async () => {
    const resolveAskStream = ipc.deferMethod("engine.askStream", { streamId: "resolved-id" });

    const handle = createAskStream(asIpc(ipc), "hello");
    // Before resolve, streamId is ""
    expect(handle.streamId).toBe("");

    resolveAskStream();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(handle.streamId).toBe("resolved-id");

    // Cleanup: finish the stream so no pending waiter hangs
    ipc.emit("engine.streamDone", { streamId: "resolved-id" });
    await Promise.resolve();
  });
});
