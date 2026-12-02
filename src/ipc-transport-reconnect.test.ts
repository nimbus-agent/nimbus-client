import { afterEach, describe, expect, it } from "bun:test";

import { closeTestServers, serveNdjson, tempEndpoint } from "../test/_socket-harness.ts";
import { IPCClient } from "./ipc-transport.js";

/**
 * One `IPCClient` reused across `disconnect()` → `connect()`.
 *
 * `disconnect()` ends the old socket but does not wait for its `close` event; on node:net (the
 * Windows transport) that event lands AFTER the method returns. Before the fix, a `connect()` made
 * in that window reset the per-connection close guard, and the OLD socket's late `close` then ran
 * the close path against the NEW connection: it marked the client disconnected, failed the new
 * connection's pending calls and fired `onClose` handlers for a death that never happened. Every
 * transport event is now tied to the connection it belongs to.
 */

afterEach(closeTestServers);

async function echoServer(): Promise<string> {
  const endpoint = tempEndpoint("nimbus-reconnect-test");
  await serveNdjson(endpoint, (line, write) => {
    const req = JSON.parse(line) as { id: string; method: string };
    write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, result: { method: req.method } })}\n`);
  });
  return endpoint;
}

describe("IPCClient reconnect", () => {
  it("a call on a new connection survives the previous socket's late close", async () => {
    const endpoint = await echoServer();
    const client = new IPCClient(endpoint);
    const closes: Error[] = [];
    client.onClose((e) => closes.push(e));
    for (let i = 0; i < 20; i++) {
      await client.connect();
      const r = await client.call<{ method: string }>("ping", { i });
      expect(r.method).toBe("ping");
      await client.disconnect();
    }
    await client.connect();
    // Let every old socket's close event land before the last call.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const r = await client.call<{ method: string }>("ping", {});
    expect(r.method).toBe("ping");
    expect(closes).toEqual([]);
    await client.disconnect();
  });

  it("immediately after reconnect, a call made before the old close lands still succeeds", async () => {
    const endpoint = await echoServer();
    const client = new IPCClient(endpoint);
    for (let i = 0; i < 20; i++) {
      await client.connect();
      await client.disconnect();
      await client.connect();
      // No wait at all: the previous socket's close is still in flight.
      const r = await client.call<{ method: string }>("ping", {});
      expect(r.method).toBe("ping");
      await client.disconnect();
    }
  });

  it("a disconnect() while the dial is in flight rejects that connect() and leaves no live socket", async () => {
    const endpoint = await echoServer();
    const client = new IPCClient(endpoint, { requestTimeoutMs: 2000 });
    const dial = client.connect();
    await client.disconnect();
    await expect(dial).rejects.toThrow(/superseded/);
    await expect(client.call("ping", {})).rejects.toThrow(/^IPC client is not connected$/);
    await client.connect();
    const r = await client.call<{ method: string }>("ping", {});
    expect(r.method).toBe("ping");
    await client.disconnect();
  });

  it("overlapping connect() calls: the earlier dial is superseded, the later one is live", async () => {
    const endpoint = await echoServer();
    const client = new IPCClient(endpoint, { requestTimeoutMs: 2000 });
    const first = client.connect();
    const second = client.connect();
    const [a, b] = await Promise.allSettled([first, second]);
    expect(a.status).toBe("rejected");
    expect(b.status).toBe("fulfilled");
    const r = await client.call<{ method: string }>("ping", {});
    expect(r.method).toBe("ping");
    await client.disconnect();
  });
});
