import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  closeTestServers,
  serveNdjson,
  type TestServer,
  tempEndpoint,
} from "../test/_socket-harness.ts";
import {
  computeProof,
  GatewayProofError,
  PROOF_LABEL_CLIENT,
  PROOF_LABEL_SERVER,
  parseHex32,
  proofMatches,
} from "./ipc-proof.js";
import { IPCClient } from "./ipc-transport.js";
import { NimbusClient } from "./nimbus-client.js";
import { ProvingIPCClient } from "./proving-ipc-client.js";

const dirs: string[] = [];
const clients: ProvingIPCClient[] = [];

afterEach(async () => {
  for (const c of clients.splice(0)) await c.disconnect();
  await closeTestServers();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const key = (fill: number): Uint8Array => new Uint8Array(32).fill(fill);
const hex = (b: Uint8Array): string => Buffer.from(b).toString("hex");

/** Bounded wait: on Windows an awaited promise that never settles can hang the whole run. */
async function within<T>(ms: number, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no result within ${String(ms)}ms`)), ms);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

function keyFile(k: Uint8Array): string {
  const dir = mkdtempSync(join(tmpdir(), "nimbus-client-proof-"));
  dirs.push(dir);
  const p = join(dir, "ipc-proof-test.key");
  writeFileSync(p, hex(k));
  return p;
}

type GatewayMode = "honest" | "silent" | "outdated" | "says-timed-out";

/** A gateway implementing S1's handshake with `serverKey`; records every method it receives. */
async function gateway(
  serverKey: Uint8Array,
  mode: GatewayMode = "honest",
  endpoint: string = tempEndpoint("nimbus-proof"),
): Promise<{ server: TestServer; methods: string[]; endpoint: string }> {
  const methods: string[] = [];
  const sn = key(3);
  let cn: Uint8Array | undefined;
  const server = await serveNdjson(endpoint, (line, write) => {
    const req = JSON.parse(line) as {
      id: string;
      method: string;
      params?: Record<string, unknown>;
    };
    methods.push(req.method);
    const reply = (body: Record<string, unknown>): void => {
      write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, ...body })}\n`);
    };
    if (req.method === "session.prove") {
      if (mode === "silent") return;
      if (mode === "outdated") {
        reply({ error: { code: -32601, message: "Method not found" } });
        return;
      }
      if (mode === "says-timed-out") {
        reply({
          error: { code: -32000, message: "IPC request timed out after 1ms: session.prove" },
        });
        return;
      }
      cn = parseHex32(req.params?.["clientNonce"]);
      if (cn === undefined) return;
      reply({
        result: {
          serverNonce: hex(sn),
          serverProof: hex(computeProof(serverKey, PROOF_LABEL_SERVER, cn, sn)),
        },
      });
      return;
    }
    if (req.method === "session.proveClient") {
      const got = parseHex32(req.params?.["clientProof"]);
      const ok =
        cn !== undefined &&
        got !== undefined &&
        proofMatches(computeProof(serverKey, PROOF_LABEL_CLIENT, cn, sn), got);
      reply(
        ok
          ? { result: { proven: true } }
          : { error: { code: -32000, message: "ERR_PROOF_REFUSED" } },
      );
      return;
    }
    reply({ result: { method: req.method } });
  });
  return { server, methods, endpoint };
}

async function client(
  endpoint: string,
  opts: ConstructorParameters<typeof ProvingIPCClient>[1] = {},
): Promise<ProvingIPCClient> {
  const c = new ProvingIPCClient(endpoint, { requestTimeoutMs: 2_000, ...opts });
  clients.push(c);
  await within(5_000, c.connect());
  return c;
}

async function proofKind(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof GatewayProofError ? e.kind : `other: ${String(e)}`;
  }
}

const proves = (methods: string[]): number => methods.filter((m) => m === "session.prove").length;

describe("ProvingIPCClient", () => {
  it("proves before a secret method, then sends it", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    await within(5_000, c.call("connector.auth", { serviceId: "github" }));
    expect(gw.methods).toEqual(["session.prove", "session.proveClient", "connector.auth"]);
  });

  it("proves before any honeytoken method, listed or not", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    await within(5_000, c.call("honeytoken.status", {}));
    expect(gw.methods).toEqual(["session.prove", "session.proveClient", "honeytoken.status"]);
  });

  it("sends a plain method with no proof", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    await within(5_000, c.call("gateway.ping", {}));
    expect(gw.methods).toEqual(["gateway.ping"]);
  });

  it("shares one handshake between concurrent secret calls", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    await within(5_000, Promise.all([c.call("vault.get", {}), c.call("connector.auth", {})]));
    expect(proves(gw.methods)).toBe(1);
  });

  it("does not prove again on a live proven connection, and does after a reconnect", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    await within(5_000, c.call("vault.get", {}));
    await within(5_000, c.connect());
    await within(5_000, c.call("vault.get", {}));
    expect(proves(gw.methods)).toBe(1);
    await c.disconnect();
    await within(5_000, c.connect());
    await within(5_000, c.call("vault.get", {}));
    expect(proves(gw.methods)).toBe(2);
  });

  it("reads the key file fresh for each connection", async () => {
    const gw = await gateway(key(7));
    const path = keyFile(key(7));
    const c = await client(gw.endpoint, { keyPath: path });
    await within(5_000, c.call("vault.get", {}));
    await c.disconnect();
    writeFileSync(path, hex(key(9))); // a rotated or stale file: the next proof must use it and fail
    await within(5_000, c.connect());
    expect(["impostor", "restarted"]).toContain(
      await proofKind(within(5_000, c.call("vault.get", {}))),
    );
  });

  it("forgets the proof when the gateway closes the connection", async () => {
    // (Re-listening on the same endpoint at once is refused on Windows, so this observes the
    // proof directly rather than proving against a second gateway.)
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    await within(5_000, c.call("vault.get", {}));
    const internals = c as unknown as { proof: Promise<void> | undefined };
    expect(internals.proof).toBeDefined();
    const closed = new Promise<void>((resolve) => c.onClose(() => resolve()));
    await gw.server.stop();
    await within(5_000, closed);
    expect(internals.proof).toBeUndefined();
  });

  it("sends nothing to an impostor and disconnects from it", async () => {
    const gw = await gateway(key(9));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    expect(await proofKind(within(5_000, c.call("connector.auth", { token: "never-sent" })))).toBe(
      "impostor",
    );
    expect(gw.methods).toEqual(["session.prove"]);
    await expect(c.call("gateway.ping", {})).rejects.toThrow(/not connected/);
  });

  it("sends nothing without a key file, and plain calls still work", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: join(tmpdir(), "nimbus-no-such-key.key") });
    expect(await proofKind(within(5_000, c.call("connector.auth", {})))).toBe("key-missing");
    expect(gw.methods).toEqual([]);
    await within(5_000, c.call("gateway.ping", {}));
  });

  it("names a gateway older than the proof, and plain calls still work", async () => {
    const gw = await gateway(key(7), "outdated");
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    expect(await proofKind(within(5_000, c.call("connector.auth", {})))).toBe("outdated");
    await within(5_000, c.call("gateway.ping", {}));
  });

  it("gives up on a silent process and disconnects", async () => {
    const gw = await gateway(key(7), "silent");
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)), proofTimeoutMs: 50 });
    expect(await proofKind(within(5_000, c.call("connector.auth", {})))).toBe("no-answer");
    await expect(c.call("gateway.ping", {})).rejects.toThrow(/not connected/);
  });

  it("a shorter request timeout still reads as no answer", async () => {
    const gw = await gateway(key(7), "silent");
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)), requestTimeoutMs: 50 });
    expect(await proofKind(within(5_000, c.call("connector.auth", {})))).toBe("no-answer");
  });

  it("a gateway error that merely says it timed out is refused, not no-answer", async () => {
    const gw = await gateway(key(7), "says-timed-out");
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    expect(await proofKind(within(5_000, c.call("connector.auth", {})))).toBe("refused");
  });

  it("a proof that resolves after the connection moved on sends nothing (white box)", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    const real = (c as unknown as { transportGeneration: number }).transportGeneration;
    (c as unknown as { runProof: () => Promise<void> }).runProof = async () => {
      // The connection changes while the proof completes.
      Object.defineProperty(c, "transportGeneration", { get: () => real + 1 });
    };
    expect(await proofKind(within(5_000, c.call("connector.auth", {})))).toBe("connection-lost");
    expect(gw.methods).not.toContain("connector.auth");
  });

  it("a secret call while disconnected is the transport's error, with no key read", async () => {
    let reads = 0;
    const c = new ProvingIPCClient(tempEndpoint("nimbus-proof-none"), {
      resolveDataDir: () => {
        reads++;
        return tmpdir();
      },
    });
    await expect(c.call("connector.auth", {})).rejects.toThrow(/^IPC client is not connected$/);
    expect(reads).toBe(0);
  });

  it("with no derivable data dir it still connects; only a secret call fails", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, {
      resolveDataDir: () => {
        throw new Error("LOCALAPPDATA is not set");
      },
    });
    await within(5_000, c.call("gateway.ping", {}));
    expect(await proofKind(within(5_000, c.call("vault.get", {})))).toBe("key-missing");
  });

  it("a reconnect while a proof waits fails that proof and leaves the new connection up", async () => {
    const gw = await gateway(key(7), "silent");
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)), proofTimeoutMs: 300 });
    const older = proofKind(c.call("connector.auth", {}));
    await c.disconnect();
    await within(5_000, c.connect());
    expect(await within(5_000, older)).not.toBe("ok");
    // The new connection is still up after the old proof gave up.
    await within(5_000, c.call("gateway.ping", {}));
  });

  it("a proof that gives up after the connection moved on leaves the new one up (white box)", async () => {
    const gw = await gateway(key(7), "silent");
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)), proofTimeoutMs: 50 });
    const pending = proofKind(c.call("connector.auth", {}));
    // A newer connection is now current (as after a disconnect + connect), but the old proof's
    // request is still in flight on this socket, so its own timeout is what ends it.
    const real = (c as unknown as { transportGeneration: number }).transportGeneration;
    Object.defineProperty(c, "transportGeneration", { get: () => real + 100 });
    expect(await within(5_000, pending)).toBe("no-answer");
    await within(5_000, c.call("gateway.ping", {}));
  });

  it("a proof that gives up closes the connection the way a death does: close handlers run", async () => {
    // Streams (askStream) end on onClose; a quiet disconnect() would leave them waiting for ever.
    const gw = await gateway(key(7), "silent");
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)), proofTimeoutMs: 50 });
    const closed = new Promise<Error>((resolve) => c.onClose((e) => resolve(e)));
    expect(await proofKind(within(5_000, c.call("connector.auth", {})))).toBe("no-answer");
    const err = await within(5_000, closed);
    expect(err.message).toMatch(/proof/);
  });

  it("a proof from an older connection never counts on a newer one, even with no close event (white box)", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    await within(5_000, c.call("vault.get", {}));
    // The connection moved on without its close reaching onClose (a framing teardown, then a
    // reconnect before node:net delivered the late close).
    const real = (c as unknown as { transportGeneration: number }).transportGeneration;
    Object.defineProperty(c, "transportGeneration", { get: () => real + 1 });
    await within(5_000, c.call("vault.get", {}));
    expect(proves(gw.methods)).toBe(2);
  });

  it("a failed older proof never clears a newer one (white box)", async () => {
    type Internals = { proof: Promise<void> | undefined; runProof: () => Promise<void> };
    const c = new ProvingIPCClient(tempEndpoint("nimbus-proof-wb"));
    const inner = c as unknown as Internals;
    const ensure = (): Promise<void> =>
      (c as unknown as { ensureProven: () => Promise<void> }).ensureProven();
    let rejectOlder: (e: Error) => void = () => {};
    inner.runProof = () =>
      new Promise<void>((_, reject) => {
        rejectOlder = reject;
      });
    const older = ensure().catch(() => undefined);
    inner.proof = undefined; // a reconnect cleared it…
    inner.runProof = () => new Promise<void>(() => {}); // …and a newer proof is running
    void ensure();
    const newer = inner.proof;
    rejectOlder(new Error("older failed"));
    await older;
    expect(inner.proof).toBe(newer);
  });
});

describe("ProvingIPCClient forwards per-call options", () => {
  it("hands opts to IPCClient.call for a plain and a secret method", async () => {
    const gw = await gateway(key(7));
    const c = await client(gw.endpoint, { keyPath: keyFile(key(7)) });
    const spy = spyOn(IPCClient.prototype, "call");
    try {
      await within(5_000, c.call("gateway.ping", {}, { timeoutMs: 1_234 }));
      await within(5_000, c.call("connector.auth", { serviceId: "github" }, { timeoutMs: 0 }));
      const forwarded = spy.mock.calls.filter(
        ([m]) => m === "gateway.ping" || m === "connector.auth",
      );
      expect(forwarded).toEqual([
        ["gateway.ping", {}, { timeoutMs: 1_234 }],
        ["connector.auth", { serviceId: "github" }, { timeoutMs: 0 }],
      ]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("NimbusClient proves the gateway", () => {
  it("connectorAuth proves first, over a real socket", async () => {
    const gw = await gateway(key(7));
    const nc = await within(
      5_000,
      NimbusClient.open({
        socketPath: gw.endpoint,
        keyPath: keyFile(key(7)),
        requestTimeoutMs: 2_000,
      }),
    );
    try {
      await within(
        2_000,
        nc.connectorAuth({ serviceId: "github", token: "t" }).catch(() => undefined),
      );
      expect(gw.methods.slice(0, 3)).toEqual([
        "session.prove",
        "session.proveClient",
        "connector.auth",
      ]);
    } finally {
      await nc.close();
    }
  });

  it("connectorAuth sends nothing to an impostor", async () => {
    const gw = await gateway(key(9));
    const nc = await within(
      5_000,
      NimbusClient.open({
        socketPath: gw.endpoint,
        keyPath: keyFile(key(7)),
        requestTimeoutMs: 2_000,
      }),
    );
    try {
      const err = await within(
        2_000,
        nc.connectorAuth({ serviceId: "github", token: "t" }).catch((e: unknown) => e),
      );
      expect(err).toBeInstanceOf(GatewayProofError);
      expect(gw.methods).not.toContain("connector.auth");
    } finally {
      await nc.close();
    }
  });
});
