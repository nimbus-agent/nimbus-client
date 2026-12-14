import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  GatewayProofError,
  parseHex32,
  proofKeyFileName,
  proveGateway,
  SECRET_IPC_METHODS,
} from "./ipc-proof.js";
import {
  type CallOptions,
  IPCClient,
  type IPCClientOptions,
  isJsonRpcError,
} from "./ipc-transport.js";
import { getNimbusPaths } from "./paths.js";

const DEFAULT_PROOF_TIMEOUT_MS = 10_000;

export type ProvingIPCClientOptions = IPCClientOptions & {
  /**
   * The gateway's proof key file. Default: `<dataDir>/ipc-proof-<id>.key` beside the gateway's
   * data (`getNimbusPaths().dataDir`). Pass it for a gateway whose data dir this package does not
   * derive. (A demo gateway, `NIMBUS_DEMO=1`, accepts no credentials at all.)
   */
  keyPath?: string;
  /** Budget for each of the proof's two requests (default 10 s). */
  proofTimeoutMs?: number;
  /** Where the gateway keeps its data (default `getNimbusPaths().dataDir`). */
  resolveDataDir?: () => string;
};

/**
 * An `IPCClient` that proves the gateway before it sends a secret-carrying method
 * ({@link SECRET_IPC_METHODS}): it holds such a call until this connection has completed the
 * gateway's handshake, and sends nothing to a process that cannot complete it — the call rejects
 * with a {@link GatewayProofError}. Other methods are untouched.
 *
 * One proof per connection, shared by concurrent calls; a `disconnect()` or the connection
 * closing clears it, and the next connection proves again with the key file read fresh.
 */
export class ProvingIPCClient extends IPCClient {
  private readonly proofSocketPath: string;
  private readonly keyPathOption: string | undefined;
  private readonly resolveDataDir: () => string;
  private readonly proofTimeoutMs: number;
  private proof: Promise<void> | undefined;
  /** The connection `proof` was made on: a proof never counts on any other. */
  private proofGeneration = -1;

  constructor(socketPath: string, opts: ProvingIPCClientOptions = {}) {
    const { keyPath, proofTimeoutMs, resolveDataDir, ...base } = opts;
    super(socketPath, base);
    this.proofSocketPath = socketPath;
    this.keyPathOption = keyPath;
    this.resolveDataDir = resolveDataDir ?? (() => getNimbusPaths().dataDir);
    // A shorter `requestTimeoutMs` fires first; `isTimeout` below still reads it as no answer.
    this.proofTimeoutMs = proofTimeoutMs ?? DEFAULT_PROOF_TIMEOUT_MS;
    // The connection died: whatever it proved is gone with it.
    this.onClose(() => {
      this.proof = undefined;
    });
  }

  override async call<T>(method: string, params?: unknown, opts?: CallOptions): Promise<T> {
    // Disconnected: let the transport say so, without reading a key or proving anything.
    if (SECRET_IPC_METHODS.has(method) && this.transportConnected) {
      await this.ensureProven();
      // Defence in depth: the proof must belong to the connection the secret is about to use.
      // (Event-loop ordering makes this unreachable today; the check keeps the guarantee local.)
      if (this.proofGeneration !== this.transportGeneration) {
        throw new GatewayProofError("connection-lost");
      }
    }
    // Forward `opts`: an override that dropped it would still type-check, and silently lose the
    // caller's per-call timeout on every connection `NimbusClient.open()` makes.
    return super.call<T>(method, params, opts);
  }

  override async disconnect(): Promise<void> {
    this.proof = undefined;
    await super.disconnect();
  }

  private ensureProven(): Promise<void> {
    // Tied to the connection, not only to close events: a connection that went away without its
    // close reaching onClose (a framing teardown, then a quick reconnect) must not keep its proof.
    if (this.proof !== undefined && this.proofGeneration !== this.transportGeneration) {
      this.proof = undefined;
    }
    if (this.proof === undefined) {
      this.proofGeneration = this.transportGeneration;
      const attempt = this.runProof();
      this.proof = attempt;
      // A failed attempt is forgotten only if it is still the current one: a newer proof
      // (after a reconnect) must not be cleared by an older one failing late.
      attempt.catch(() => {
        if (this.proof === attempt) this.proof = undefined;
      });
    }
    return this.proof;
  }

  private runProof(): Promise<void> {
    const generation = this.transportGeneration;
    return proveGateway(
      {
        call: (method, params) => super.call<unknown>(method, params),
        readKey: () => this.readKey(),
        // Only the connection this proof ran on is closed, never a newer one — and closed as a
        // failure, so close handlers (streams on this connection) run.
        disconnect: async () => {
          if (this.transportGeneration !== generation) return;
          this.proof = undefined;
          this.abortConnection(new Error("IPC connection closed: the gateway proof failed"));
        },
        // The transport's own timeout only: a gateway's JSON-RPC error that merely says it timed
        // out is an answer (a refusal), not silence.
        isTimeout: (e) =>
          !isJsonRpcError(e) && e instanceof Error && e.message.startsWith("IPC request timed out"),
      },
      { timeoutMs: this.proofTimeoutMs },
    );
  }

  private readKey(): Uint8Array | undefined {
    try {
      const path =
        this.keyPathOption ??
        join(this.resolveDataDir(), proofKeyFileName(this.proofSocketPath, process.platform));
      return parseHex32(readFileSync(path, "utf8"));
    } catch {
      return undefined;
    }
  }
}
