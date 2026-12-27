// A notification handler's own failure, over a real socket or pipe.

import { afterEach, describe, expect, test } from "bun:test";
import { IPCClient } from "../src/ipc-transport.ts";
import { closeTestServers, serveNdjson, tempEndpoint } from "./_socket-harness.ts";

const clients: IPCClient[] = [];

afterEach(async () => {
  for (const c of clients.splice(0)) await c.disconnect();
  await closeTestServers();
});

/** A client on a gateway that sends an `evt` notification ahead of every reply. */
async function notifyingClient(): Promise<IPCClient> {
  const server = await serveNdjson(tempEndpoint("nimbus-handlers"), (line, write) => {
    const { id } = JSON.parse(line) as { id: string };
    write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "evt", params: { n: 1 } })}\n` +
        `${JSON.stringify({ jsonrpc: "2.0", id, result: "ok" })}\n`,
    );
  });
  const c = new IPCClient(server.endpoint, { requestTimeoutMs: 2_000 });
  clients.push(c);
  await c.connect();
  return c;
}

describe("a notification handler that fails", () => {
  test("costs neither its siblings, the pending call nor the connection", async () => {
    const c = await notifyingClient();
    const seen: unknown[] = [];
    let closes = 0;
    c.onClose(() => {
      closes += 1;
    });
    c.onNotification("evt", () => {
      throw new Error("handler A failed");
    });
    c.onNotification("evt", (p) => seen.push(p));

    expect(await c.call<string>("first")).toBe("ok");
    expect(seen).toEqual([{ n: 1 }]);
    expect(await c.call<string>("second")).toBe("ok");
    expect(seen).toHaveLength(2);
    expect(closes).toBe(0);
  });
});

describe("handlers removed during delivery", () => {
  test("a handler that removes itself skips nobody", async () => {
    const c = await notifyingClient();
    const ran: string[] = [];
    const once = (): void => {
      ran.push("once");
      c.offNotification("evt", once);
    };
    c.onNotification("evt", once);
    c.onNotification("evt", () => ran.push("after"));

    await c.call("first");
    await c.call("second");
    expect(ran).toEqual(["once", "after", "after"]);
  });

  test("a sibling removed during delivery still gets the frame being delivered", async () => {
    const c = await notifyingClient();
    const ran: string[] = [];
    const sibling = (): void => {
      ran.push("sibling");
    };
    c.onNotification("evt", () => {
      ran.push("remover");
      c.offNotification("evt", sibling);
    });
    c.onNotification("evt", sibling);
    c.onNotification("evt", () => ran.push("last"));

    await c.call("first");
    expect(ran).toEqual(["remover", "sibling", "last"]);
    await c.call("second");
    expect(ran).toEqual(["remover", "sibling", "last", "remover", "last"]);
  });
});
