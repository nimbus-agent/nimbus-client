// Dispatch internals, driven without a socket.

import { describe, expect, test } from "bun:test";
import { IPCClient } from "../src/ipc-transport.ts";
import { INTERNAL_FAKE_PATH } from "./_ipc-transport.ts";

// ---------------------------------------------------------------------------
// IPCClient — socket-free dispatch tests via private method casting
// These cover branches that cannot be reached from the socket path cross-platform.
// ---------------------------------------------------------------------------

describe("IPCClient dispatch internals (no socket)", () => {
  // Helper to access private methods
  type InternalClient = {
    onTransportData: (chunk: Uint8Array) => void;
    dispatchLine: (line: string) => void;
    dispatchRpcLine: (o: Record<string, unknown>) => void;
    dispatchNotificationLine: (o: Record<string, unknown>) => void;
    failAll: (reason: unknown) => void;
    rawWrite: (s: string) => void;
    endWindowsTransport: () => void;
    endUnixTransport: () => void;
    connected: boolean;
    netSocket: { write: (s: string) => void; end: () => void } | null;
    bunSocket: { write: (s: string) => void; end: () => void } | null;
    pending: Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>;
    // The production key type is `string`. It is widened to `unknown` in this
    // test-only view so a test can plant a non-string key and prove that a
    // malformed `method` never reaches a handler.
    notifHandlers: Map<unknown, Set<(p: unknown) => void>>;
  };

  function internal(c: IPCClient): InternalClient {
    return c as unknown as InternalClient;
  }

  function toChunk(s: string): Uint8Array {
    return new TextEncoder().encode(s);
  }

  test("failAll with empty pending map returns early without iterating", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    // No pending entries — should return without throwing
    expect(ic.pending.size).toBe(0);
    ic.failAll(new Error("should not matter"));
    expect(ic.pending.size).toBe(0);
  });

  test("failAll with non-Error reason wraps it in an Error", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    // Add a pending entry manually
    let rejectedWith: Error | undefined;
    ic.pending.set("s:test-id", {
      resolve: (_v: unknown) => {
        /* noop */
      },
      reject: (e: Error) => {
        rejectedWith = e;
      },
    });
    // Pass a non-Error string as reason — should wrap it
    ic.failAll("string failure reason");
    expect(rejectedWith).toBeInstanceOf(Error);
    expect(rejectedWith?.message).toBe("string failure reason");
    expect(ic.pending.size).toBe(0);
  });

  test("failAll with non-Error non-string reason wraps via String()", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let rejectedWith: Error | undefined;
    ic.pending.set("s:test-id", {
      resolve: (_v: unknown) => {
        /* noop */
      },
      reject: (e: Error) => {
        rejectedWith = e;
      },
    });
    ic.failAll(42);
    expect(rejectedWith?.message).toBe("42");
  });

  test("onTransportData calls failAll when ingest throws (NdjsonLineReader too-large line)", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let rejectedWith: Error | undefined;
    ic.pending.set("s:sentinel", {
      resolve: (_v: unknown) => {
        /* noop */
      },
      reject: (e: Error) => {
        rejectedWith = e;
      },
    });
    // Push a 2MB line (exceeds 1MB limit) — will cause NdjsonLineReader to throw
    const bigLine = `${"x".repeat(2 * 1024 * 1024)}\n`;
    ic.onTransportData(toChunk(bigLine));
    expect(rejectedWith).toBeInstanceOf(Error);
    expect(rejectedWith?.message).toMatch(/1MB/);
  });

  test("dispatchLine silently drops invalid JSON", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    // Should not throw
    ic.dispatchLine("this is not json");
    expect(ic.pending.size).toBe(0);
  });

  test("dispatchLine silently drops line without jsonrpc 2.0", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    ic.dispatchLine(JSON.stringify({ jsonrpc: "1.0", id: "x", result: "bad" }));
    expect(ic.pending.size).toBe(0);
  });

  test("dispatchLine routes message with id to dispatchRpcLine", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let resolved: unknown;
    ic.pending.set("s:my-id", {
      resolve: (v: unknown) => {
        resolved = v;
      },
      reject: (_e: Error) => {
        /* noop */
      },
    });
    ic.dispatchLine(JSON.stringify({ jsonrpc: "2.0", id: "my-id", result: "dispatched" }));
    expect(resolved).toBe("dispatched");
  });

  test("dispatchLine routes message without id to dispatchNotificationLine", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const notifsSeen: unknown[] = [];
    c.onNotification("test.event", (p) => notifsSeen.push(p));
    const ic = internal(c);
    ic.dispatchLine(JSON.stringify({ jsonrpc: "2.0", method: "test.event", params: { x: 1 } }));
    expect(notifsSeen).toEqual([{ x: 1 }]);
  });

  test("dispatchRpcLine drops message when id is not string or number", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    // Boolean id — should be silently dropped
    ic.dispatchRpcLine({ jsonrpc: "2.0", id: true, result: "ignored" });
    expect(ic.pending.size).toBe(0);
  });

  test("dispatchRpcLine drops message when no pending entry matches id", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    // No pending registered, but valid id type — should silently return
    ic.dispatchRpcLine({ jsonrpc: "2.0", id: "nonexistent-id", result: "dropped" });
    expect(ic.pending.size).toBe(0);
  });

  test("dispatchRpcLine resolves with undefined when no result key in response", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let resolved: unknown = "sentinel";
    ic.pending.set("s:x", {
      resolve: (v: unknown) => {
        resolved = v;
      },
      reject: (_e: Error) => {
        /* noop */
      },
    });
    // No "result" key — should resolve with undefined
    ic.dispatchRpcLine({ jsonrpc: "2.0", id: "x" });
    expect(resolved).toBeUndefined();
  });

  test("dispatchRpcLine rejects with jsonRpcErrorMessage when error key present", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let rejectedWith: Error | undefined;
    ic.pending.set("s:err-id", {
      resolve: (_v: unknown) => {
        /* noop */
      },
      reject: (e: Error) => {
        rejectedWith = e;
      },
    });
    ic.dispatchRpcLine({ jsonrpc: "2.0", id: "err-id", error: { message: "internal error" } });
    expect(rejectedWith?.message).toBe("internal error");
  });

  test("dispatchRpcLine rejects with default message when error has no message key", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let rejectedWith: Error | undefined;
    ic.pending.set("s:err-id2", {
      resolve: (_v: unknown) => {
        /* noop */
      },
      reject: (e: Error) => {
        rejectedWith = e;
      },
    });
    ic.dispatchRpcLine({ jsonrpc: "2.0", id: "err-id2", error: {} });
    expect(rejectedWith?.message).toBe("JSON-RPC error");
  });

  test("dispatchNotificationLine drops message with non-string method", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    const seen: unknown[] = [];
    // Two traps for the two ways the non-string guard can rot. The first fires
    // if `method` is ever coerced (String(123) === "123"); the second fires if
    // the guard is dropped and the raw number is used as the lookup key.
    c.onNotification("123", (p) => seen.push(p));
    ic.notifHandlers.set(123, new Set([(p: unknown) => seen.push(p)]));

    // Must be inert, not a throw: a malformed frame arrives from the socket.
    expect(() =>
      ic.dispatchNotificationLine({ jsonrpc: "2.0", method: 123, params: { x: 1 } }),
    ).not.toThrow();
    expect(seen).toEqual([]);
  });

  test("dispatchNotificationLine drops message with no registered handlers", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    const seen: unknown[] = [];
    c.onNotification("other.event", (p) => seen.push(p));

    // A lookup miss must be a silent no-op: without the `undefined` guard the
    // iteration below throws, and the throw escapes into the socket's data
    // callback rather than reaching any caller.
    expect(() =>
      ic.dispatchNotificationLine({ jsonrpc: "2.0", method: "unregistered", params: {} }),
    ).not.toThrow();
    // No cross-talk into an unrelated method's handlers...
    expect(seen).toEqual([]);
    // ...and the miss must not materialise an empty handler set (a
    // get-or-create regression leaks one entry per unknown method seen).
    expect(ic.notifHandlers.has("unregistered")).toBe(false);
  });

  test("dispatchNotificationLine delivers params=undefined when params key absent", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    const seen: unknown[] = [];
    c.onNotification("my.event", (p) => seen.push(p));
    ic.dispatchNotificationLine({ jsonrpc: "2.0", method: "my.event" });
    expect(seen).toEqual([undefined]);
  });

  test("rawWrite is a no-op when both netSocket and bunSocket are null", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    expect(ic.netSocket).toBeNull();
    expect(ic.bunSocket).toBeNull();
    // Should not throw
    ic.rawWrite("test message\n");
  });

  test("rawWrite writes to netSocket when netSocket is not null", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    const written: string[] = [];
    ic.netSocket = {
      write: (s: string) => {
        written.push(s);
      },
      end: () => {
        /* noop */
      },
    };
    ic.rawWrite("hello\n");
    expect(written).toEqual(["hello\n"]);
  });

  test("rawWrite writes to bunSocket when netSocket is null and bunSocket is not null", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    const written: string[] = [];
    ic.bunSocket = {
      write: (s: string) => {
        written.push(s);
      },
      end: () => {
        /* noop */
      },
    };
    ic.rawWrite("world\n");
    expect(written).toEqual(["world\n"]);
  });

  test("endWindowsTransport returns early when netSocket is null", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    expect(ic.netSocket).toBeNull();
    // Should not throw
    ic.endWindowsTransport();
    expect(ic.netSocket).toBeNull();
  });

  test("endWindowsTransport calls end() and nullifies netSocket when not null", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let ended = false;
    ic.netSocket = {
      write: (_s: string) => {
        /* noop */
      },
      end: () => {
        ended = true;
      },
    };
    ic.endWindowsTransport();
    expect(ended).toBe(true);
    expect(ic.netSocket).toBeNull();
  });

  test("endUnixTransport returns early when bunSocket is null", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    expect(ic.bunSocket).toBeNull();
    // Should not throw
    ic.endUnixTransport();
    expect(ic.bunSocket).toBeNull();
  });

  test("endUnixTransport calls end() and nullifies bunSocket when not null", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let ended = false;
    ic.bunSocket = {
      write: (_s: string) => {
        /* noop */
      },
      end: () => {
        ended = true;
      },
    };
    ic.endUnixTransport();
    expect(ended).toBe(true);
    expect(ic.bunSocket).toBeNull();
  });

  test("dispatchRpcLine resolves with numeric id from pending (number id key path)", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = internal(c);
    let resolvedValue: unknown = "unset";
    // Register pending with numeric id key
    ic.pending.set("n:7", {
      resolve: (v: unknown) => {
        resolvedValue = v;
      },
      reject: (_e: Error) => {
        /* noop */
      },
    });
    // Dispatch a response with numeric id 7 — exercises the number path in idKey
    ic.dispatchRpcLine({ jsonrpc: "2.0", id: 7, result: "numeric-resolved" });
    expect(resolvedValue).toBe("numeric-resolved");
    expect(ic.pending.size).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// IPCClient — offNotification, request timeout, and write-failure handling
// (socket-free, so these run cross-platform including on Windows).
// ---------------------------------------------------------------------------

describe("IPCClient offNotification", () => {
  type Dispatchable = {
    dispatchNotificationLine: (o: Record<string, unknown>) => void;
    notifHandlers: Map<string, Set<(p: unknown) => void>>;
  };
  const dispatch = (c: IPCClient, method: string, params: unknown): void => {
    (c as unknown as Dispatchable).dispatchNotificationLine({ jsonrpc: "2.0", method, params });
  };

  test("a removed handler stops receiving notifications", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const seen: unknown[] = [];
    const h = (p: unknown): void => {
      seen.push(p);
    };
    c.onNotification("evt", h);
    dispatch(c, "evt", { n: 1 });
    c.offNotification("evt", h);
    dispatch(c, "evt", { n: 2 });
    expect(seen).toEqual([{ n: 1 }]);
  });

  test("removing the last handler deletes the method's handler set", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const h = (): void => undefined;
    c.onNotification("evt", h);
    c.offNotification("evt", h);
    expect((c as unknown as Dispatchable).notifHandlers.has("evt")).toBe(false);
  });

  test("offNotification for an unknown method is a no-op", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    expect(() => c.offNotification("never-registered", () => undefined)).not.toThrow();
  });

  test("removing one of several handlers leaves the others attached", () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const a: unknown[] = [];
    const b: unknown[] = [];
    const ha = (p: unknown): void => {
      a.push(p);
    };
    const hb = (p: unknown): void => {
      b.push(p);
    };
    c.onNotification("evt", ha);
    c.onNotification("evt", hb);
    c.offNotification("evt", ha);
    dispatch(c, "evt", { v: 1 });
    expect(a).toEqual([]);
    expect(b).toEqual([{ v: 1 }]);
  });
});
