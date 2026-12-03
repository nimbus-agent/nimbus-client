import { describe, expect, it } from "bun:test";

import {
  computeProof,
  GatewayProofError,
  type GatewayProofErrorKind,
  PROOF_LABEL_CLIENT,
  PROOF_LABEL_SERVER,
  type ProofIo,
  parseHex32,
  proofKeyFileName,
  proofMatches,
  proveGateway,
  SECRET_IPC_METHODS,
} from "./ipc-proof.js";
import { JsonRpcError } from "./ipc-transport.js";

const seq = (start: number): Uint8Array => Uint8Array.from({ length: 32 }, (_, i) => start + i);
const hex = (b: Uint8Array): string => Buffer.from(b).toString("hex");

// S1's fixed vectors, computed independently in Python; Nimbus's parity test holds them equal.
const VECTOR_SERVER_PROOF = "48f387e1034272dbbb6114055bd8b62515c11605760bb982a117c52bf9458eb8";
const VECTOR_CLIENT_PROOF = "8411e0574e5107a07a3d61bd88a19d320b21ed1be58a6a10309dfadfcaa72a09";

describe("proof crypto", () => {
  it("matches S1's fixed proof vectors", () => {
    const [k, c, s] = [seq(0), seq(32), seq(64)];
    expect(hex(computeProof(k, PROOF_LABEL_SERVER, c, s))).toBe(VECTOR_SERVER_PROOF);
    expect(hex(computeProof(k, PROOF_LABEL_CLIENT, c, s))).toBe(VECTOR_CLIENT_PROOF);
  });

  it("names the key file as the gateway does, case-insensitively on Windows", () => {
    expect(proofKeyFileName("/run/user/1000/nimbus-gateway.sock", "linux")).toBe(
      "ipc-proof-0eb3b2fc3e3374dc.key",
    );
    expect(proofKeyFileName(String.raw`\\.\pipe\nimbus-gateway`, "win32")).toBe(
      "ipc-proof-cc8c33c3b314ce21.key",
    );
    expect(proofKeyFileName(String.raw`\\.\PIPE\Nimbus-Gateway`, "win32")).toBe(
      "ipc-proof-cc8c33c3b314ce21.key",
    );
  });

  it("parses exactly 64 lowercase hex characters", () => {
    expect(parseHex32("ab".repeat(32))).toEqual(new Uint8Array(32).fill(0xab));
    for (const bad of ["AB".repeat(32), "ab".repeat(32).slice(1), "", 7, null, undefined]) {
      expect(parseHex32(bad)).toBeUndefined();
    }
  });

  it("compares in constant time and rejects a flipped bit or a short value", () => {
    const p = computeProof(seq(0), PROOF_LABEL_SERVER, seq(32), seq(64));
    expect(proofMatches(p, Uint8Array.from(p))).toBe(true);
    const flipped = Uint8Array.from(p);
    flipped[31] = (flipped[31] ?? 0) ^ 1;
    expect(proofMatches(p, flipped)).toBe(false);
    expect(proofMatches(p, p.slice(0, 31))).toBe(false);
  });

  it("lists the gateway's thirteen secret-carrying methods", () => {
    expect([...SECRET_IPC_METHODS].sort()).toEqual([
      "clip.pair",
      "connector.auth",
      "data.export",
      "data.import",
      "extension.credentialSet",
      "federation.pair",
      "lan.openPairingWindow",
      "scim.setToken",
      "teamvault.put",
      "toolgen.create",
      "toolgen.credentialSet",
      "vault.get",
      "vault.set",
    ]);
  });
});

type Reply = (method: string, params: Record<string, unknown>) => Promise<unknown>;

/** An honest gateway holding `key`. */
function honest(key: Uint8Array): Reply {
  const sn = seq(64);
  let cn: Uint8Array | undefined;
  return async (method, params) => {
    if (method === "session.prove") {
      cn = parseHex32(params["clientNonce"]);
      if (cn === undefined) throw new Error("bad nonce");
      return {
        serverNonce: hex(sn),
        serverProof: hex(computeProof(key, PROOF_LABEL_SERVER, cn, sn)),
      };
    }
    const got = parseHex32(params["clientProof"]);
    const ok =
      cn !== undefined &&
      got !== undefined &&
      proofMatches(computeProof(key, PROOF_LABEL_CLIENT, cn, sn), got);
    if (!ok) throw new JsonRpcError("ERR_PROOF_REFUSED", -32000, undefined);
    return { proven: true };
  };
}

function harness(
  reply: Reply,
  keys: (Uint8Array | undefined)[] = [seq(0)],
): {
  io: ProofIo;
  calls: { method: string; params: Record<string, unknown> }[];
  disconnects: () => number;
} {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  let disconnects = 0;
  let reads = 0;
  const io: ProofIo = {
    call: (method, params) => {
      calls.push({ method, params: params as Record<string, unknown> });
      return reply(method, params as Record<string, unknown>);
    },
    readKey: () => keys[Math.min(reads++, keys.length - 1)],
    disconnect: async () => {
      disconnects++;
    },
    isTimeout: (e) => e instanceof Error && e.message.startsWith("IPC request timed out"),
  };
  return { io, calls, disconnects: () => disconnects };
}

async function kindOf(p: Promise<void>): Promise<GatewayProofErrorKind | "ok"> {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof GatewayProofError) return e.kind;
    throw e;
  }
}

const OPTS = { timeoutMs: 1_000 };

describe("proveGateway", () => {
  it("proves an honest gateway in two requests, sending the client proof for its own nonce", async () => {
    const h = harness(honest(seq(0)));
    expect(await kindOf(proveGateway(h.io, OPTS))).toBe("ok");
    expect(h.calls.map((c) => c.method)).toEqual(["session.prove", "session.proveClient"]);
    const cn = parseHex32(h.calls[0]?.params["clientNonce"]);
    if (cn === undefined) throw new Error("no nonce");
    expect(h.calls[1]?.params["clientProof"]).toBe(
      hex(computeProof(seq(0), PROOF_LABEL_CLIENT, cn, seq(64))),
    );
    expect(h.disconnects()).toBe(0);
  });

  it("sends nothing without a key", async () => {
    const h = harness(honest(seq(0)), [undefined]);
    expect(await kindOf(proveGateway(h.io, OPTS))).toBe("key-missing");
    expect(h.calls).toEqual([]);
  });

  it("names an old gateway, a gateway without its key, and a refusal", async () => {
    const rpc =
      (message: string, code: number): Reply =>
      async () => {
        throw new JsonRpcError(message, code, undefined);
      };
    expect(await kindOf(proveGateway(harness(rpc("Method not found", -32601)).io, OPTS))).toBe(
      "outdated",
    );
    expect(await kindOf(proveGateway(harness(rpc("ERR_PROOF_UNAVAILABLE", -32000)).io, OPTS))).toBe(
      "unavailable",
    );
    expect(await kindOf(proveGateway(harness(rpc("ERR_PROOF_REFUSED", -32000)).io, OPTS))).toBe(
      "refused",
    );
  });

  it("disconnects an impostor before it gets a client proof", async () => {
    const h = harness(honest(seq(100)));
    expect(await kindOf(proveGateway(h.io, OPTS))).toBe("impostor");
    expect(h.calls.map((c) => c.method)).toEqual(["session.prove"]);
    expect(h.disconnects()).toBe(1);
  });

  it("treats a malformed prove reply as an impostor", async () => {
    const good = "ab".repeat(32);
    for (const body of [
      { serverNonce: 7, serverProof: good },
      { serverNonce: good, serverProof: good.slice(1) },
      { serverNonce: good.toUpperCase(), serverProof: good },
      {},
      "x",
      null,
    ]) {
      const h = harness(async () => body);
      expect(await kindOf(proveGateway(h.io, OPTS))).toBe("impostor");
    }
  });

  it("reports a restart when the key file changed under the proof", async () => {
    const h = harness(honest(seq(100)), [seq(0), seq(100)]);
    expect(await kindOf(proveGateway(h.io, OPTS))).toBe("restarted");
    expect(h.disconnects()).toBe(1);
  });

  it("refuses anything but proven: true", async () => {
    const gw = honest(seq(0));
    const h = harness(async (m, p) => (m === "session.proveClient" ? { proven: false } : gw(m, p)));
    expect(await kindOf(proveGateway(h.io, OPTS))).toBe("refused");
  });

  it("names no answer — its own budget or the caller's request timeout — and disconnects", async () => {
    const silent = harness(() => new Promise<unknown>(() => {}));
    expect(await kindOf(proveGateway(silent.io, { timeoutMs: 20 }))).toBe("no-answer");
    expect(silent.disconnects()).toBe(1);
    const callerTimeout = harness(async () => {
      throw new Error("IPC request timed out after 100ms: session.prove");
    });
    expect(await kindOf(proveGateway(callerTimeout.io, OPTS))).toBe("no-answer");
    expect(callerTimeout.disconnects()).toBe(1);
  });

  it("names a dropped connection and keeps it (nothing to close)", async () => {
    const h = harness(async () => {
      throw new Error("IPC client is not connected");
    });
    expect(await kindOf(proveGateway(h.io, OPTS))).toBe("connection-lost");
    expect(h.disconnects()).toBe(0);
  });

  it("never puts a path, a key file name or key material in a message", () => {
    const kinds: GatewayProofErrorKind[] = [
      "key-missing",
      "impostor",
      "restarted",
      "refused",
      "unavailable",
      "outdated",
      "no-answer",
      "connection-lost",
    ];
    for (const k of kinds) {
      const m = new GatewayProofError(k).message;
      expect(m).not.toMatch(/[/\\]/);
      expect(m).not.toContain("ipc-proof-");
      expect(m).not.toMatch(/[0-9a-f]{16}/i);
    }
  });
});
