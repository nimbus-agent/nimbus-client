/**
 * Proving the gateway before a secret crosses the local IPC (Nimbus "IPC secrets" design, slices
 * S1–S3). The gateway writes a fresh 32-byte key to an owner-only file at every start; a client
 * proves the gateway holds it, and proves it holds it too, before sending a secret-carrying method.
 *
 * Byte for byte the gateway's (`packages/gateway/src/ipc/proof/ipc-proof-crypto.ts`), the Nimbus
 * CLI's and the desktop bridge's: HMAC-SHA256 over `UTF-8(label) ‖ 0x00 ‖ clientNonce ‖
 * serverNonce`, keys, nonces and proofs as exactly 64 lowercase hex characters. Nimbus's
 * `packages/cli/src/lib/ipc-proof/client-proof-parity.test.ts` holds the release of this package
 * that Nimbus pins equal to the CLI's copy, which Nimbus holds equal to the gateway's.
 *
 * Node-compatible: `node:crypto` only.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { isJsonRpcError } from "./ipc-transport.js";

/** IPC methods that carry a secret in their params or their result (the gateway's list). */
export const SECRET_IPC_METHODS: ReadonlySet<string> = new Set([
  "connector.auth",
  "vault.set",
  "vault.get",
  "extension.credentialSet",
  "toolgen.credentialSet",
  "toolgen.create",
  "scim.setToken",
  "teamvault.put",
  "clip.pair",
  "lan.openPairingWindow",
  // The backup passphrase (export and import) and a one-time federation pairing code.
  "data.export",
  "data.import",
  "federation.pair",
]);

/** The gateway's rule: a listed method, or any `honeytoken.` one (which says where a decoy lies). */
export function needsProvenConnection(method: string): boolean {
  return SECRET_IPC_METHODS.has(method) || method.startsWith("honeytoken.");
}

export const PROOF_LABEL_SERVER = "nimbus-ipc-v1/server";
export const PROOF_LABEL_CLIENT = "nimbus-ipc-v1/client";

const HEX32 = /^[0-9a-f]{64}$/;

/** Exactly 64 lowercase hex characters → 32 bytes; anything else (any type) → `undefined`. */
export function parseHex32(value: unknown): Uint8Array | undefined {
  if (typeof value !== "string" || !HEX32.test(value)) return undefined;
  return Uint8Array.from(Buffer.from(value, "hex"));
}

function toHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

export function computeProof(
  key: Uint8Array,
  label: string,
  clientNonce: Uint8Array,
  serverNonce: Uint8Array,
): Uint8Array {
  const mac = createHmac("sha256", key);
  mac.update(Buffer.from(label, "utf8"));
  mac.update(Uint8Array.of(0));
  mac.update(clientNonce);
  mac.update(serverNonce);
  return Uint8Array.from(mac.digest());
}

/** Constant-time equality (`timingSafeEqual`); unequal lengths are simply unequal. */
export function proofMatches(expected: Uint8Array, received: Uint8Array): boolean {
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/**
 * The key file's name for one socket: `ipc-proof-<16 hex of SHA-256(socket path)>.key`, the path
 * lower-cased on Windows (pipe names are case-insensitive).
 */
export function proofKeyFileName(socketPath: string, platform: NodeJS.Platform): string {
  const canonical = platform === "win32" ? socketPath.toLowerCase() : socketPath;
  const id = createHash("sha256").update(canonical, "utf8").digest("hex").slice(0, 16);
  return `ipc-proof-${id}.key`;
}

export type GatewayProofErrorKind =
  | "key-missing"
  | "impostor"
  | "restarted"
  | "refused"
  | "unavailable"
  | "outdated"
  | "no-answer"
  | "connection-lost";

/** Fixed text per kind: no path, key, nonce or proof — library errors end up in logs. */
const MESSAGES: Readonly<Record<GatewayProofErrorKind, string>> = {
  "key-missing":
    "Could not verify the Nimbus gateway: its proof key is missing or unreadable, so the secret was not sent. If the gateway was started by an older Nimbus, restart it (nimbus stop, then nimbus start). If the gateway keeps its data somewhere else, pass the keyPath option.",
  impostor:
    "Something other than your Nimbus gateway is answering on the gateway's socket. The secret was not sent and the connection was closed.",
  restarted:
    "The Nimbus gateway restarted while connecting. The secret was not sent and the connection was closed; reconnect (open a new client) and try again.",
  refused: "The Nimbus gateway refused the proof. The secret was not sent.",
  unavailable:
    'The Nimbus gateway could not publish its proof key; its log says why, on a line starting "ipc proof: unavailable". The secret was not sent.',
  outdated:
    "The Nimbus gateway running now predates the proof, so the secret was not sent. Restart it (nimbus stop, then nimbus start).",
  "no-answer":
    "The process on the gateway's socket did not answer the proof in time. The secret was not sent and the connection was closed.",
  "connection-lost":
    "The connection to the Nimbus gateway closed during the proof. The secret was not sent.",
};

/** Why a proof failed; `kind` names the cause, the message the fix. */
export class GatewayProofError extends Error {
  readonly kind: GatewayProofErrorKind;
  constructor(kind: GatewayProofErrorKind) {
    super(MESSAGES[kind]);
    this.name = "GatewayProofError";
    this.kind = kind;
  }
}

/** What {@link proveGateway} needs from one connection. */
export type ProofIo = {
  /** Sends one request on the connection being proven. */
  readonly call: (method: string, params: unknown) => Promise<unknown>;
  /** Reads the key file fresh; `undefined` when it is missing or malformed. */
  readonly readKey: () => Uint8Array | undefined;
  /** Closes the connection being proven (after an impostor, a restart or no answer). */
  readonly disconnect: () => Promise<void>;
  /** Whether a transport error is the caller's own request timeout firing. */
  readonly isTimeout: (e: unknown) => boolean;
};

const TIMED_OUT = Symbol("proof step timed out");

/** One proof request with its own time budget; every failure is a {@link GatewayProofError}. */
async function proofStep(
  io: ProofIo,
  method: string,
  params: unknown,
  timeoutMs: number,
): Promise<Record<string, unknown> | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
  });
  let r: unknown;
  try {
    r = await Promise.race([io.call(method, params), timedOut]);
  } catch (e) {
    if (io.isTimeout(e)) r = TIMED_OUT;
    else throw failureOf(e);
  } finally {
    clearTimeout(timer);
  }
  if (r === TIMED_OUT) {
    await io.disconnect();
    throw new GatewayProofError("no-answer");
  }
  return typeof r === "object" && r !== null ? (r as Record<string, unknown>) : undefined;
}

function failureOf(e: unknown): GatewayProofError {
  if (!isJsonRpcError(e)) return new GatewayProofError("connection-lost");
  if (e.code === -32601) return new GatewayProofError("outdated");
  if (e.message === "ERR_PROOF_UNAVAILABLE") return new GatewayProofError("unavailable");
  return new GatewayProofError("refused");
}

/**
 * Proves the gateway on one connection (S1's two steps), or throws {@link GatewayProofError}.
 * Nothing is sent without a key; a gateway whose server proof does not match is disconnected
 * before anything else happens.
 */
export async function proveGateway(io: ProofIo, opts: { timeoutMs: number }): Promise<void> {
  const key = io.readKey();
  if (key === undefined) throw new GatewayProofError("key-missing");
  const clientNonce = Uint8Array.from(randomBytes(32));
  const reply = await proofStep(
    io,
    "session.prove",
    { clientNonce: toHex(clientNonce) },
    opts.timeoutMs,
  );
  const serverNonce = parseHex32(reply?.["serverNonce"]);
  const serverProof = parseHex32(reply?.["serverProof"]);
  if (
    serverNonce === undefined ||
    serverProof === undefined ||
    !proofMatches(computeProof(key, PROOF_LABEL_SERVER, clientNonce, serverNonce), serverProof)
  ) {
    await io.disconnect();
    const again = io.readKey();
    // A rotated key file means the gateway restarted under us; the same key means whatever
    // answered does not hold it.
    if (again !== undefined && !proofMatches(again, key)) {
      throw new GatewayProofError("restarted");
    }
    throw new GatewayProofError("impostor");
  }
  const clientProof = toHex(computeProof(key, PROOF_LABEL_CLIENT, clientNonce, serverNonce));
  const done = await proofStep(io, "session.proveClient", { clientProof }, opts.timeoutMs);
  if (done?.["proven"] !== true) throw new GatewayProofError("refused");
}
