// Driving a stream in the askStream test files.

import { createAskStream } from "../src/ask-stream.ts";
import type { StreamEvent } from "../src/stream-events.ts";
import { asIpc, type FakeIpc } from "./_fake-ipc.ts";

/**
 * The transport fake is the SHARED one (`./_fake-ipc.ts`), not a private copy.
 * This file used to carry its own `FakeIpc` class plus five hand-rolled inline
 * fakes — six independent transcriptions of `IPCClient`'s surface in one file,
 * which is exactly how a fake stops matching the thing it stands in for. The
 * shared fake already had the three behaviours those copies existed for:
 * `setResponse` (fix one method's answer), `deferMethod` (hold a call in flight
 * and release it later) and `failMethod` (make a call reject).
 */
export const DEFAULT_STREAM_ID = "stream-1";

// Restore globalThis.fetch if a test mutates it (safety net)
export const originalFetch = globalThis.fetch;

export async function startAndDrain(
  ipcInstance: FakeIpc,
  opts?: Parameters<typeof createAskStream>[2],
): Promise<{
  handle: ReturnType<typeof createAskStream>;
  events: StreamEvent[];
  drain: Promise<void>;
}> {
  const handle = createAskStream(asIpc(ipcInstance), "hello", opts);
  const events: StreamEvent[] = [];
  const drain = (async () => {
    for await (const ev of handle) events.push(ev);
  })();
  await Promise.resolve();
  await Promise.resolve();
  return { handle, events, drain };
}

/**
 * Start a stream, break out of `for await` after the first event, and let
 * everything settle. Two tests drive exactly this scenario and assert different
 * halves of it — the RPC that goes out, and what the consumer saw.
 */
export async function startAndBreakAfterFirstToken(ipcInstance: FakeIpc): Promise<{
  handle: ReturnType<typeof createAskStream>;
  events: StreamEvent[];
}> {
  const handle = createAskStream(asIpc(ipcInstance), "hello");
  const events: StreamEvent[] = [];
  const drain = (async () => {
    for await (const ev of handle) {
      events.push(ev);
      break;
    }
  })();
  await Promise.resolve();
  await Promise.resolve();

  ipcInstance.emit("engine.streamToken", { streamId: DEFAULT_STREAM_ID, text: "first" });
  await drain;
  return { handle, events };
}
