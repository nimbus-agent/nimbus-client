import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  effectiveTimeoutMs,
  IPCClient,
  idKey,
  jsonRpcErrorMessage,
  tryParseJsonRecord,
} from "../src/ipc-transport.ts";
import {
  closeTestServers,
  type RespondToLine,
  serveNdjson,
  type TestServer,
  tempEndpoint,
} from "./_socket-harness.ts";

// Socket-free internal tests never connect, so this path is only a constructor argument; build it
// cross-platform via tmpdir() rather than a hardcoded POSIX literal.
const INTERNAL_FAKE_PATH = join(tmpdir(), "nimbus-ipc-internal.sock");

// The socket-backed tests below used to stand up their gateway with
// `Bun.listen({ unix })`, which cannot open a Windows named pipe — so every one
// of them carried `skipIf(isWin)` and the Windows CI leg proved nothing about
// the transport it is the only leg to exercise. The shared harness speaks both,
// so they run everywhere now.
let socketPath: string;
let server: TestServer | undefined;

beforeEach(() => {
  socketPath = tempEndpoint("nimbus-ipc");
});
afterEach(async () => {
  server = undefined;
  await closeTestServers();
});

async function startServer(respond: RespondToLine): Promise<void> {
  server = await serveNdjson(socketPath, respond);
}

// ---------------------------------------------------------------------------
// Pure helper: idKey
// ---------------------------------------------------------------------------

describe("idKey", () => {
  test("number id returns n: prefix", () => {
    expect(idKey(42)).toBe("n:42");
  });

  test("string id returns s: prefix", () => {
    expect(idKey("abc-123")).toBe("s:abc-123");
  });
});

// ---------------------------------------------------------------------------
// Pure helper: jsonRpcErrorMessage
// ---------------------------------------------------------------------------

describe("jsonRpcErrorMessage", () => {
  test("returns default for a primitive (number)", () => {
    expect(jsonRpcErrorMessage(404)).toBe("JSON-RPC error");
  });

  test("returns default for null", () => {
    expect(jsonRpcErrorMessage(null)).toBe("JSON-RPC error");
  });

  test("returns default for a string primitive", () => {
    expect(jsonRpcErrorMessage("raw string")).toBe("JSON-RPC error");
  });

  test("returns default for object without message key", () => {
    expect(jsonRpcErrorMessage({ code: -32600 })).toBe("JSON-RPC error");
  });

  test("returns default when message is a non-string (number)", () => {
    expect(jsonRpcErrorMessage({ message: 99 })).toBe("JSON-RPC error");
  });

  test("returns default when message is null", () => {
    expect(jsonRpcErrorMessage({ message: null })).toBe("JSON-RPC error");
  });

  test("returns the message string when present", () => {
    expect(jsonRpcErrorMessage({ message: "something went wrong" })).toBe("something went wrong");
  });
});

// ---------------------------------------------------------------------------
// Pure helper: tryParseJsonRecord
// ---------------------------------------------------------------------------

describe("tryParseJsonRecord", () => {
  test("returns parsed object for valid JSON", () => {
    expect(tryParseJsonRecord('{"key":"val"}')).toEqual({ key: "val" });
  });

  test("returns undefined for invalid JSON (catch arm)", () => {
    expect(tryParseJsonRecord("{not valid json!")).toBeUndefined();
  });

  test("returns undefined for empty string", () => {
    expect(tryParseJsonRecord("")).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// IPCClient — existing socket-free tests
// ---------------------------------------------------------------------------

describe("IPCClient", () => {
  test("call() throws when not connected", async () => {
    const c = new IPCClient(socketPath);
    await expect(c.call("x", {})).rejects.toThrow(/not connected/);
  });

  test("resolves a matching JSON-RPC response", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string; method: string };
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: { echoed: req.method } })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    expect(await c.call<{ echoed: string }>("ping", { a: 1 })).toEqual({ echoed: "ping" });
    await c.disconnect();
  });

  test("resolves with undefined result when response has no result key", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // Deliberately omit "result" — exercises the `hasOwn(o, "result") ? o.result : undefined` branch
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("no-result", {});
    expect(result).toBeUndefined();
    await c.disconnect();
  });

  test("rejects on a JSON-RPC error response", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, error: { message: "boom" } })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    await expect(c.call("x", {})).rejects.toThrow("boom");
    await c.disconnect();
  });

  test("rejects with default message when error has no message field", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // error object without a `message` key → falls through to "JSON-RPC error"
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, error: { code: -32600 } })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    await expect(c.call("bad-err", {})).rejects.toThrow("JSON-RPC error");
    await c.disconnect();
  });

  test("dispatches notifications to onNotification handlers", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      write(`${JSON.stringify({ jsonrpc: "2.0", method: "evt.ping", params: { n: 1 } })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: null })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const seen: unknown[] = [];
    c.onNotification("evt.ping", (p) => seen.push(p));
    await c.call("trigger", {});
    expect(seen).toEqual([{ n: 1 }]);
    await c.disconnect();
  });

  test("dispatches notifications without params (no params key)", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // notification without params key
      write(`${JSON.stringify({ jsonrpc: "2.0", method: "evt.noparams" })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: null })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const seen: unknown[] = [];
    c.onNotification("evt.noparams", (p) => seen.push(p));
    await c.call("trigger", {});
    expect(seen).toEqual([undefined]);
    await c.disconnect();
  });

  test("second onNotification handler on same method is added to existing set", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      write(`${JSON.stringify({ jsonrpc: "2.0", method: "evt.multi", params: { v: 42 } })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: null })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const a: unknown[] = [];
    const b: unknown[] = [];
    c.onNotification("evt.multi", (p) => a.push(p));
    // Second registration on same method — hits the "set already exists" branch
    c.onNotification("evt.multi", (p) => b.push(p));
    await c.call("trigger", {});
    expect(a).toEqual([{ v: 42 }]);
    expect(b).toEqual([{ v: 42 }]);
    await c.disconnect();
  });

  test("notification for unknown method is silently dropped", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // Send a notification for a method that has no handler registered
      write(`${JSON.stringify({ jsonrpc: "2.0", method: "unregistered.event", params: {} })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "ok" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("trigger", {});
    // The unhandled notification must not throw — result should resolve normally
    expect(result).toBe("ok");
    await c.disconnect();
  });

  test("ignores lines with non-2.0 jsonrpc version", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // Send a malformed version first, then the real reply
      write(`${JSON.stringify({ jsonrpc: "1.0", id: req.id, result: "bad" })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "good" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("test", {});
    expect(result).toBe("good");
    await c.disconnect();
  });

  test("ignores lines that are invalid JSON", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      write("not valid json at all\n");
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "after-junk" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("test", {});
    expect(result).toBe("after-junk");
    await c.disconnect();
  });

  test("ignores RPC response with wrong id (id mismatch)", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // First send a reply for a different id (should be ignored), then the correct one
      write(`${JSON.stringify({ jsonrpc: "2.0", id: "wrong-id-99", result: "wrong" })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "correct" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("test", {});
    expect(result).toBe("correct");
    await c.disconnect();
  });

  test("ignores RPC response whose id is not a string or number", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // id is null — not string/number, should be silently dropped
      write(`${JSON.stringify({ jsonrpc: "2.0", id: null, result: "nope" })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "yes" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("test", {});
    expect(result).toBe("yes");
    await c.disconnect();
  });

  test("ignores notification with non-string method", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // notification where method is a number — should be ignored
      write(`${JSON.stringify({ jsonrpc: "2.0", method: 42, params: {} })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "fine" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("test", {});
    expect(result).toBe("fine");
    await c.disconnect();
  });

  test("connect() is idempotent: a second call leaves the live socket usable", async () => {
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "still-here" })}
`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    await expect(c.connect()).resolves.toBeUndefined();
    await expect(c.call<string>("test", {})).resolves.toBe("still-here");
    // The assertion that earns the test. "Resolves without throwing" does NOT
    // distinguish an early return from a second dial — both resolve, and the call
    // above round-trips either way, because a replacement socket works fine. Only
    // the server can see the difference, so it is the server that is asked.
    //
    // It is asserted AFTER the round-trip on purpose: both ends share one event
    // loop, so the server's `connection` event has not necessarily been processed
    // when `connect()` resolves. A completed request/response has, by definition,
    // gone through it.
    expect(server?.accepted()).toBe(1);
    await c.disconnect();
  });

  test("call() without params omits params key from the request", async () => {
    let receivedNoParams = false;
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string; params?: unknown };
      receivedNoParams = !Object.hasOwn(req, "params");
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "ok" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    await c.call("no-params");
    expect(receivedNoParams).toBe(true);
    await c.disconnect();
  });

  test("disconnect() rejects in-flight calls", async () => {
    await startServer(() => {
      /* never responds */
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const pending = c.call("hang", {});
    await c.disconnect();
    await expect(pending).rejects.toThrow(/disconnected/);
  });

  test("disconnect() on an already-disconnected client is a no-op", async () => {
    await startServer(() => {
      /* never responds */
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    await c.disconnect();
    // Second disconnect: no pending calls, and no socket left to end. Both teardown
    // helpers early-return on a null socket, and this assertion is what holds them
    // to it — without the guards, `.end()` on null throws out of disconnect() and
    // this test fails.
    await expect(c.disconnect()).resolves.toBeUndefined();
  });

  test("socket close rejects in-flight calls with connection-closed error", async () => {
    await startServer(() => {
      // Intentionally never writes — the server is stopped forcefully instead.
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const pendingCall = c.call<unknown>("test", {});
    // Force-close: `stop()` destroys the live connection, not just the listener.
    await server?.stop();
    server = undefined;
    await expect(pendingCall).rejects.toThrow();
  });

  test("number id in RPC response is dispatched correctly", async () => {
    // Use a custom server that replies with a numeric id
    await startServer((line, write) => {
      const req = JSON.parse(line) as { id: string };
      // Reply with a numeric id — exercises the number arm of idKey in dispatchRpcLine
      // We send the numeric reply BEFORE the real one to exercise the number branch path
      // (the numeric id won't match the UUID-based pending — it will hit the "pend undefined" branch)
      write(`${JSON.stringify({ jsonrpc: "2.0", id: 12345, result: "numeric" })}\n`);
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "matched" })}\n`);
    });
    const c = new IPCClient(socketPath);
    await c.connect();
    const result = await c.call<unknown>("test", {});
    // The numeric id should be silently dropped (no matching pending), and the UUID reply matches
    expect(result).toBe("matched");
    await c.disconnect();
  });
});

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

describe("IPCClient.call timeout + write failure", () => {
  type Connectable = {
    connected: boolean;
    netSocket: { write: (s: string) => void; end: () => void } | null;
  };

  test("call() rejects when the request timeout elapses with no response", async () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH, { requestTimeoutMs: 30 });
    const ic = c as unknown as Connectable;
    ic.connected = true;
    ic.netSocket = { write: () => undefined, end: () => undefined };
    await expect(c.call("hang", {})).rejects.toThrow(/timed out after 30ms/);
  });

  test("call() rejects immediately when the transport has no socket to write to", async () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = c as unknown as Connectable;
    // Report connected but leave both sockets null — rawWrite cannot send.
    ic.connected = true;
    await expect(c.call("orphan", {})).rejects.toThrow(/write failed/);
  });

  test("requestTimeoutMs: 0 disables the timeout (call stays pending)", async () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH, { requestTimeoutMs: 0 });
    const ic = c as unknown as Connectable;
    ic.connected = true;
    ic.netSocket = { write: () => undefined, end: () => undefined };
    const pending = c.call("hang", {});
    // Attach a handler so the eventual rejection (from disconnect) isn't unhandled.
    const settled = pending.then(
      () => "resolved",
      () => "rejected",
    );
    const race = await Promise.race([
      settled,
      new Promise<string>((r) => {
        setTimeout(() => r("still-pending"), 80);
      }),
    ]);
    expect(race).toBe("still-pending");
    // Clean up: settle the still-pending call so nothing dangles after the test.
    await c.disconnect();
    expect(await settled).toBe("rejected");
  });
});

describe("IPCClient.call per-call timeout", () => {
  type Connectable = {
    connected: boolean;
    netSocket: { write: (s: string) => void; end: () => void } | null;
  };

  function hungClient(requestTimeoutMs: number): IPCClient {
    const c = new IPCClient(INTERNAL_FAKE_PATH, { requestTimeoutMs });
    const ic = c as unknown as Connectable;
    ic.connected = true;
    ic.netSocket = { write: () => undefined, end: () => undefined };
    return c;
  }

  /** Settles to a label, or "still-pending" after `ms`. */
  async function stateAfter(p: Promise<unknown>, ms: number): Promise<string> {
    const settled = p.then(
      () => "resolved",
      (e: unknown) => (e instanceof Error ? e.message : "rejected"),
    );
    return await Promise.race([
      settled,
      new Promise<string>((r) => {
        setTimeout(() => r("still-pending"), ms);
      }),
    ]);
  }

  test("a per-call timeoutMs shorter than the connection's fires first", async () => {
    const c = hungClient(5_000);
    const err = await c.call("hang", {}, { timeoutMs: 20 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    // The exact prefix ProvingIPCClient's `isTimeout` matches on.
    expect((err as Error).message.startsWith("IPC request timed out after")).toBe(true);
    expect((err as Error).message).toBe("IPC request timed out after 20ms: hang");
    await c.disconnect();
  });

  test("a per-call timeoutMs longer than the connection's outlives the connection default", async () => {
    const c = hungClient(20);
    const pending = c.call("hang", {}, { timeoutMs: 5_000 });
    pending.catch(() => undefined);
    // Well past the connection's 20 ms: still waiting on its own 5 s budget.
    expect(await stateAfter(pending, 80)).toBe("still-pending");
    await c.disconnect();
    await expect(pending).rejects.toThrow();
  });

  test("a per-call timeoutMs of 0 disables the timeout for that call", async () => {
    const c = hungClient(20);
    const pending = c.call("hang", {}, { timeoutMs: 0 });
    pending.catch(() => undefined);
    expect(await stateAfter(pending, 80)).toBe("still-pending");
    await c.disconnect();
    await expect(pending).rejects.toThrow();
  });

  test("absent opts (or absent timeoutMs) leave the connection's timeout in force", async () => {
    const c = hungClient(20);
    await expect(c.call("hang", {})).rejects.toThrow("IPC request timed out after 20ms: hang");
    await expect(c.call("hang", {}, {})).rejects.toThrow("IPC request timed out after 20ms: hang");
  });
  // `setTimeout` fires a delay above 2^31 − 1 (or a non-number delay) after about 1 ms: each of
  // these must leave the call waiting, never time it out at once.
  for (const t of [Number.POSITIVE_INFINITY, Number.NaN, 3e9, Number.MAX_SAFE_INTEGER, 0]) {
    test(`a per-call timeoutMs of ${t} does not time the call out at once`, async () => {
      const c = hungClient(5_000);
      const pending = c.call("hang", {}, { timeoutMs: t });
      pending.catch(() => undefined);
      expect(await stateAfter(pending, 60)).toBe("still-pending");
      await c.disconnect();
      await expect(pending).rejects.toThrow();
    });

    test(`a connection requestTimeoutMs of ${t} does not time a call out at once`, async () => {
      const c = hungClient(t);
      const pending = c.call("hang", {});
      pending.catch(() => undefined);
      expect(await stateAfter(pending, 60)).toBe("still-pending");
      await c.disconnect();
      await expect(pending).rejects.toThrow();
    });
  }
});

describe("effectiveTimeoutMs", () => {
  test("0, negative and non-finite values disable the timeout", () => {
    for (const t of [0, -1, -0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(effectiveTimeoutMs(t)).toBeUndefined();
    }
  });

  test("a finite positive value is kept, capped at the timer ceiling", () => {
    expect(effectiveTimeoutMs(1)).toBe(1);
    expect(effectiveTimeoutMs(30_000)).toBe(30_000);
    expect(effectiveTimeoutMs(2_147_483_647)).toBe(2_147_483_647);
    expect(effectiveTimeoutMs(3e9)).toBe(2_147_483_647);
    expect(effectiveTimeoutMs(Number.MAX_SAFE_INTEGER)).toBe(2_147_483_647);
  });
});
