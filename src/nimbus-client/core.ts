/**
 * The base of the client's chain of domain classes: the connection, the kind it declared and its
 * teardown. A method for a domain goes in that domain's class in this folder, its signature in
 * `client-like.ts`, and its double in the same-named file of `../mock-client/`. A new domain is a new
 * class that extends the last one in the chain, which `NimbusClient` then extends.
 */

import type { DeclaredClientKind } from "../client-kind.js";
import type { IPCClient } from "../ipc-transport.js";
import type { NimbusClient, NimbusClientOptions } from "../nimbus-client.js";

let readIpc: (client: ClientCore) => IPCClient;
type CloseHandler = (err: Error) => void;
let readPendingWaits: (client: ClientCore) => Set<CloseHandler>;

/** The connection behind `client`. A function, not a member, so that no consumer can reach it. */
export function ipcOf(client: ClientCore): IPCClient {
  return readIpc(client);
}

/** Notification waits that must also end on an explicit client close. */
export function pendingWaitsOf(client: ClientCore): Set<CloseHandler> {
  return readPendingWaits(client);
}

/** The transport reports unexpected closes only. Release both registrations together. */
export function trackNotificationWait(
  ipc: IPCClient,
  fail: CloseHandler,
  waits?: Set<CloseHandler>,
): () => void {
  ipc.onClose(fail);
  waits?.add(fail);
  return () => {
    ipc.offClose(fail);
    waits?.delete(fail);
  };
}

export class ClientCore {
  private readonly ipc: IPCClient;
  private readonly pendingWaits = new Set<CloseHandler>();
  /**
   * The kind the gateway recorded for this connection when {@link NimbusClientOptions.kind} was
   * passed to {@link NimbusClient.open}; `undefined` when no kind was declared or the gateway is too
   * old to know `session.declareKind`.
   */
  readonly declaredKind: DeclaredClientKind | undefined;

  static {
    readIpc = (client) => client.ipc;
    readPendingWaits = (client) => client.pendingWaits;
  }

  constructor(ipc: IPCClient, declaredKind?: DeclaredClientKind) {
    this.ipc = ipc;
    this.declaredKind = declaredKind;
  }

  async close(): Promise<void> {
    // Acknowledged requests are no longer pending calls. Disconnect first so an
    // in-flight acknowledgement can settle through its usual failure path.
    const waits = [...this.pendingWaits];
    this.pendingWaits.clear();
    await this.ipc.disconnect();
    for (const fail of waits) fail(new Error("IPC disconnected"));
  }
}
