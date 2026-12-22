import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { IPCClient, idKey, jsonRpcErrorMessage, tryParseJsonRecord } from "../src/ipc-transport.ts";
import {
  closeTestServers,
  type RespondToLine,
  serveNdjson,
  type TestServer,
  tempEndpoint,
} from "./_socket-harness.ts";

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
