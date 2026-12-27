import { STREAM_EVENT_ROUTES } from "./ask-stream/events.js";
import { createEventQueue } from "./event-queue.js";
import type { IPCClient } from "./ipc-transport.js";
import { trackNotificationWait } from "./nimbus-client/core.js";
import type { AskStreamHandle, AskStreamOptions, StreamEvent } from "./stream-events.js";

export function createAskStream(
  ipc: IPCClient,
  input: string,
  opts: AskStreamOptions = {},
  waits?: Set<(err: Error) => void>,
): AskStreamHandle {
  const events = createEventQueue<StreamEvent>();
  let streamIdResolved: string | undefined;
  let cancelled = false;
  let unsubscribers: Array<() => void> = [];
  // Notifications that arrive before engine.askStream resolves the streamId are
  // buffered here and replayed once the id is known (see the subscribe-before-send
  // note below), so tokens pipelined in the same socket chunk as the RPC response
  // are not lost.
  let early: Array<() => void> = [];

  const finish = (): void => {
    events.close(() => {
      early = [];
      for (const u of unsubscribers) u();
      unsubscribers = [];
    });
  };

  const cancelUpstream = async (sid: string): Promise<void> => {
    await ipc.call("engine.cancelStream", { streamId: sid }).catch(() => undefined);
  };

  const matchesStream = (params: unknown): params is { streamId: string } => {
    return (
      typeof params === "object" &&
      params !== null &&
      typeof (params as { streamId?: unknown }).streamId === "string"
    );
  };

  // Wrap a typed handler so it (a) buffers events that arrive before the streamId
  // is known and (b) only fires for events tagged with *our* streamId.
  const whenMatched =
    (handler: (params: { streamId: string }) => void) =>
    (params: unknown): void => {
      const run = (): void => {
        if (matchesStream(params) && params.streamId === streamIdResolved) handler(params);
      };
      if (streamIdResolved === undefined) {
        early.push(run);
        return;
      }
      run();
    };

  // Register notification handlers *before* sending engine.askStream. The RPC
  // response and the first stream notifications flow over the same socket and are
  // dispatched synchronously line-by-line, so a handler attached only after the
  // awaited response would miss tokens delivered in the same chunk.
  const register = (method: string, handler: (p: unknown) => void): void => {
    ipc.onNotification(method, handler);
    unsubscribers.push(() => ipc.offNotification(method, handler));
  };
  for (const [method, read] of STREAM_EVENT_ROUTES) {
    register(
      method,
      whenMatched((params) => {
        const ev = read(params);
        if (ev === null) return;
        events.push(ev);
        if (ev.type === "done" || ev.type === "error") finish();
      }),
    );
  }

  /**
   * An unexpected transport close must end the stream, not strand it.
   *
   * This is precisely the shape `IPCClient.onClose` documents: `engine.askStream`
   * resolves immediately with a streamId and every subsequent event arrives as a
   * NOTIFICATION, so once that RPC has settled there is no pending `call()` left
   * for `failAll` to reject. Without this handler a gateway that dies mid-answer
   * leaves the consumer's `for await` waiting forever — `failAll` runs over an
   * empty pending map, `notifyClosed` over an empty handler set, and nothing ever
   * settles a parked `next()`.
   *
   * Registered here rather than in each consumer so every caller inherits it; the
   * CLI already hand-rolls this for its own notification-waits.
   *
   * `finish()` removes both the transport handler and the client's explicit close
   * registration, so a completed stream cannot be retained by either.
   */
  const onTransportClose = (err: Error): void => {
    const code = streamIdResolved === undefined ? "stream_start_failed" : "transport_closed";
    events.push({ type: "error", code, message: err.message });
    finish();
  };
  unsubscribers.push(trackNotificationWait(ipc, onTransportClose, waits));

  const onAbort = (): void => {
    cancelled = true;
    const sid = streamIdResolved;
    if (sid !== undefined) void cancelUpstream(sid);
    finish();
  };

  const startPromise = (async (): Promise<string> => {
    const params: Record<string, unknown> = { input };
    if (opts.sessionId !== undefined) params["sessionId"] = opts.sessionId;
    if (opts.agent !== undefined) params["agent"] = opts.agent;
    // `timeoutMs` bounds only this acknowledgement: tokens are notifications, never timed.
    const result = await ipc.call<{ streamId?: string }>(
      "engine.askStream",
      params,
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    const sid = result?.streamId;
    if (typeof sid !== "string") {
      events.push({ type: "error", code: "no_stream_id", message: "Gateway returned no streamId" });
      finish();
      throw new Error("no_stream_id");
    }
    streamIdResolved = sid;
    // Replay notifications that arrived before the streamId was known.
    const buffered = early;
    early = [];
    for (const run of buffered) run();
    // A cancel/return that fired before the id resolved still needs to reach the
    // gateway now that we know the streamId — check this before the `closed` guard.
    if (cancelled) {
      await cancelUpstream(sid);
      finish();
      return sid;
    }
    if (events.closed) return sid;
    if (opts.signal !== undefined) {
      const signal = opts.signal;
      if (signal.aborted) {
        await cancelUpstream(sid);
        finish();
      } else {
        signal.addEventListener("abort", onAbort, { once: true });
        unsubscribers.push(() => signal.removeEventListener("abort", onAbort));
      }
    }
    return sid;
  })();

  startPromise.catch((err: unknown) => {
    // A failed stream start (transport/RPC rejection) surfaces as an error event
    // so a `for await` consumer can distinguish it from a clean empty stream.
    // No-op if the stream already finished (e.g. the no_stream_id path above).
    events.push({
      type: "error",
      code: "stream_start_failed",
      message: err instanceof Error ? err.message : String(err),
    });
    finish();
  });

  const handle: AskStreamHandle = {
    /** Empty string until engine.askStream resolves; safe to read after the first awaited event. */
    get streamId(): string {
      return streamIdResolved ?? "";
    },
    async cancel(): Promise<void> {
      cancelled = true;
      const sid = streamIdResolved;
      if (sid !== undefined) await cancelUpstream(sid);
      finish();
    },
    [Symbol.asyncIterator](): AsyncIterator<StreamEvent> {
      return {
        next(): Promise<IteratorResult<StreamEvent>> {
          return events.next();
        },
        return(): Promise<IteratorResult<StreamEvent>> {
          // Breaking out of `for await` must also tell the gateway to stop.
          cancelled = true;
          const sid = streamIdResolved;
          if (sid !== undefined) void cancelUpstream(sid);
          finish();
          return Promise.resolve({ value: undefined as unknown as StreamEvent, done: true });
        },
      };
    },
  };

  return handle;
}
