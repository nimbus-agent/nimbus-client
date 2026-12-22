// askStream against a closing connection, a refused cancel and a timeout.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_STREAM_ID,
  originalFetch,
  startAndBreakAfterFirstToken,
  startAndDrain,
} from "./_ask-stream.ts";
import { FakeIpc } from "./_fake-ipc.ts";

let ipc: FakeIpc;

beforeEach(() => {
  ipc = new FakeIpc();
  ipc.setResponse("engine.askStream", { streamId: DEFAULT_STREAM_ID });
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

/**
 * The transport documents `onClose` as the escape hatch for a consumer awaiting
 * NOTIFICATIONS: `engine.askStream` resolves immediately with a streamId, so
 * once it has settled there is no pending `call()` left for `failAll` to reject.
 * `createAskStream` never bound it — a gateway dying mid-answer left the
 * consumer's `for await` waiting forever.
 *
 * These tests would HANG (and time out) against the unfixed implementation,
 * which is exactly the failure being fixed.
 */
describe("askStream — unexpected transport close", () => {
  test("emits a transport_closed error and terminates instead of hanging", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamToken", { streamId: "stream-1", text: "partial" });

    ipc.emitClose(new Error("socket closed"));

    await drain; // hangs forever without the onClose binding
    expect(events.map((e) => e.type)).toEqual(["token", "error"]);
    expect(events[1]).toMatchObject({ type: "error", code: "transport_closed" });
  });

  test("terminates even when the close arrives before any token", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emitClose(new Error("gateway died"));
    await drain;
    expect(events).toEqual([{ type: "error", code: "transport_closed", message: "gateway died" }]);
  });

  test("carries the close reason through, so the consumer can report why", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emitClose(new Error("EPIPE"));
    await drain;
    expect((events[0] as { message: string }).message).toBe("EPIPE");
  });

  /**
   * The removable-handler rule: `finish()` drains `unsubscribers`, which now
   * includes `offClose`. A completed stream must not keep its closure — and the
   * handle behind it — reachable from a live connection.
   */
  test("detaches its close handler once the stream finishes normally", async () => {
    const { events, drain } = await startAndDrain(ipc);
    ipc.emit("engine.streamDone", { streamId: "stream-1" });
    await drain;
    expect(ipc.closeHandlers.size).toBe(0);

    // A later close must not append anything to an already-finished stream.
    ipc.emitClose(new Error("late close"));
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  test("detaches its close handler after cancel() too", async () => {
    const { handle, drain } = await startAndDrain(ipc);
    await handle.cancel();
    await drain;
    expect(ipc.closeHandlers.size).toBe(0);
  });

  test("registers exactly one close handler per stream", async () => {
    await startAndDrain(ipc);
    expect(ipc.closeHandlers.size).toBe(1);
  });
});

/**
 * `engine.cancelStream` is best effort. By the time a consumer cancels, the gateway
 * may already have finished the stream, forgotten it, or be going away — and the
 * consumer's stream must still end locally, without a rejection it never asked for.
 * Every other cancel test answers `cancelStream` successfully, so the path that
 * absorbs its failure was never taken.
 */
describe("askStream — the gateway rejects engine.cancelStream", () => {
  const cancelStreamParams = (): unknown[] =>
    ipc.calls.filter((c) => c.method === "engine.cancelStream").map((c) => c.params);

  test("cancel() still resolves and ends the stream", async () => {
    ipc.failMethod("engine.cancelStream", "unknown streamId");
    const { handle, events, drain } = await startAndDrain(ipc);

    await expect(handle.cancel()).resolves.toBeUndefined();
    await drain;

    expect(events).toEqual([]);
    // Attempted with this stream's id: the failure was absorbed, not the call skipped.
    expect(cancelStreamParams()).toEqual([{ streamId: DEFAULT_STREAM_ID }]);
  });

  test("breaking out of for-await still ends the stream, with no stray rejection", async () => {
    // The iterator's return() fires cancelStream without awaiting it, so an
    // unabsorbed rejection here would surface as an unhandled one, not a throw.
    ipc.failMethod("engine.cancelStream", "unknown streamId");
    const { events } = await startAndBreakAfterFirstToken(ipc);
    // Let the fire-and-forget cancel settle inside this test.
    await Promise.resolve();
    await Promise.resolve();

    expect(events).toEqual([{ type: "token", text: "first" }]);
    expect(cancelStreamParams()).toEqual([{ streamId: DEFAULT_STREAM_ID }]);
  });
});

describe("askStream timeoutMs", () => {
  test("passes timeoutMs to the engine.askStream acknowledgement only", async () => {
    const { drain } = await startAndDrain(ipc, { timeoutMs: 90_000 });
    ipc.emit("engine.streamToken", { streamId: DEFAULT_STREAM_ID, text: "a" });
    ipc.emit("engine.streamDone", { streamId: DEFAULT_STREAM_ID });
    await drain;
    const start = ipc.calls.find((c) => c.method === "engine.askStream");
    expect(start).toEqual({
      method: "engine.askStream",
      params: { input: "hello" },
      opts: { timeoutMs: 90_000 },
    });
  });

  test("timeoutMs: 0 is passed through as 0, not dropped", async () => {
    const { handle, drain } = await startAndDrain(ipc, { timeoutMs: 0 });
    await handle.cancel();
    await drain;
    expect(ipc.calls.find((c) => c.method === "engine.askStream")?.opts).toEqual({
      timeoutMs: 0,
    });
  });

  test("without timeoutMs, the acknowledgement carries no opts", async () => {
    const { handle, drain } = await startAndDrain(ipc);
    await handle.cancel();
    await drain;
    expect(ipc.calls.find((c) => c.method === "engine.askStream")).toEqual({
      method: "engine.askStream",
      params: { input: "hello" },
    });
  });
});
