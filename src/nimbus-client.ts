/**
 * The real client. Its methods live in one class per domain under `nimbus-client/`, chained from
 * `ClientCore`; this file opens the connection and re-exports the client's types.
 */

import type { DeclarableClientKind, DeclaredClientKind } from "./client-kind.js";
import { type IPCClient, isJsonRpcError } from "./ipc-transport.js";
import type { NimbusClientLike } from "./nimbus-client/client-like.js";
import { SharingClient } from "./nimbus-client/sharing.js";
import { ProvingIPCClient } from "./proving-ipc-client.js";
import { validateDeclareKind } from "./validate.js";

export * from "./audit.js";
export * from "./client-kind.js";
export * from "./connectors.js";
export * from "./consent.js";
export * from "./diagnostics.js";
export * from "./egress.js";
export * from "./metrics.js";
export type { NimbusClientLike } from "./nimbus-client/client-like.js";
export * from "./search.js";
export * from "./sessions.js";
export * from "./workflows.js";

export type NimbusClientOptions = {
  socketPath: string;
  /**
   * Per-request timeout in milliseconds passed to the transport. A call that
   * receives no response within this window rejects. `0` disables it.
   * Default: 30000.
   */
  requestTimeoutMs?: number;
  /**
   * The gateway's proof key file, which `connectorAuth` proves the gateway against before it
   * sends a secret. Default: beside the gateway's data (`getNimbusPaths().dataDir`). Pass it for
   * a gateway whose data dir this package does not derive. (A demo gateway, `NIMBUS_DEMO=1`,
   * refuses `connector.auth` outright.)
   */
  keyPath?: string;
  /**
   * The kind of client this connection is, declared to the gateway (`session.declareKind`) as the
   * first frame after connecting. The gateway records it once per connection (the first declaration
   * wins) and serves some methods only to the owner's own surfaces: `cli`, `ui` (the desktop app) and
   * `editor` (an editor extension). It is a declaration, not proof. A gateway too old to know the
   * method leaves the connection undeclared, and {@link NimbusClient.declaredKind} is `undefined`.
   * Omit it to stay undeclared.
   */
  kind?: DeclarableClientKind;
};

/** JSON-RPC "method not found": what a gateway older than a method answers it with. */
const METHOD_NOT_FOUND = -32601;

/**
 * Typed convenience wrapper over the Gateway JSON-RPC IPC surface.
 */
export class NimbusClient extends SharingClient implements NimbusClientLike {
  private constructor(ipc: IPCClient, declaredKind?: DeclaredClientKind) {
    super(ipc, declaredKind);
  }

  static async open(opts: NimbusClientOptions): Promise<NimbusClient> {
    // Proves the gateway before any secret-carrying method (connectorAuth) leaves this process.
    const ipc = new ProvingIPCClient(opts.socketPath, {
      ...(opts.requestTimeoutMs === undefined ? {} : { requestTimeoutMs: opts.requestTimeoutMs }),
      ...(opts.keyPath === undefined ? {} : { keyPath: opts.keyPath }),
    });
    await ipc.connect();
    if (opts.kind === undefined) return new NimbusClient(ipc);
    // The first frame on the connection: the gateway records the first declaration and ignores the rest.
    let declared: DeclaredClientKind | undefined;
    try {
      declared = validateDeclareKind(
        "session.declareKind",
        await ipc.call("session.declareKind", { kind: opts.kind }),
      );
    } catch (e) {
      // A gateway too old to know the method leaves the connection undeclared, as it always was.
      if (isJsonRpcError(e) && e.code === METHOD_NOT_FOUND) return new NimbusClient(ipc);
      await ipc.disconnect();
      throw e;
    }
    return new NimbusClient(ipc, declared);
  }
}
