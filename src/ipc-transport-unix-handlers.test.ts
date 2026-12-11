import { describe, expect, it } from "bun:test";

import { IPCClient } from "./ipc-transport.js";

/**
 * The Bun unix-socket callbacks, driven directly.
 *
 * Bun reports a reset peer through `close` on every real socket tried (an orderly destroy, a
 * destroy with unread bytes, a write after the peer left), so the `error` callback cannot be
 * provoked from outside. `unixSocketHandlers` is the seam; these tests call what it returns.
 */

class ExposedClient extends IPCClient {
  handlers(gen: number): ReturnType<IPCClient["unixSocketHandlers"]> {
    return this.unixSocketHandlers(gen);
  }
  currentGeneration(): number {
    const gen: unknown = Reflect.get(this, "generation");
    if (typeof gen !== "number") throw new Error("generation is not a number");
    return gen;
  }
}

function watched(): { client: ExposedClient; closes: string[] } {
  const client = new ExposedClient("unused-endpoint");
  const closes: string[] = [];
  client.onClose((err) => {
    closes.push(err.message);
  });
  return { client, closes };
}

describe("IPCClient unix socket callbacks", () => {
  it("error notifies close once, with the error wording rather than the close wording", () => {
    const { client, closes } = watched();
    const handlers = client.handlers(client.currentGeneration());

    handlers.error();
    // Bun fires `error` and then `close` for one dead socket; the once-guard must hold.
    handlers.close();

    expect(closes).toEqual(["IPC connection error"]);
  });

  it("close notifies close with the close wording", () => {
    const { client, closes } = watched();
    client.handlers(client.currentGeneration()).close();
    expect(closes).toEqual(["IPC connection closed"]);
  });

  it("callbacks of a superseded dial are ignored", () => {
    const { client, closes } = watched();
    const stale = client.handlers(client.currentGeneration() - 1);

    stale.error();
    stale.close();

    expect(closes).toEqual([]);
  });
});
