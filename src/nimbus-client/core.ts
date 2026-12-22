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
let readPendingBriefWaits: (client: ClientCore) => Set<(err: Error) => void>;

/** The connection behind `client`. A function, not a member, so that no consumer can reach it. */
export function ipcOf(client: ClientCore): IPCClient {
  return readIpc(client);
}

/** Where an agent brief wait registers its rejecter, for {@link ClientCore.close} to fail. */
export function pendingBriefWaitsOf(client: ClientCore): Set<(err: Error) => void> {
  return readPendingBriefWaits(client);
}

export class ClientCore {
  private readonly ipc: IPCClient;
  /** Rejecters of the agent brief waits in flight, failed by {@link close}. */
  private readonly pendingBriefWaits = new Set<(err: Error) => void>();
  /**
   * The kind the gateway recorded for this connection when {@link NimbusClientOptions.kind} was
   * passed to {@link NimbusClient.open}; `undefined` when no kind was declared or the gateway is too
   * old to know `session.declareKind`.
   */
  readonly declaredKind: DeclaredClientKind | undefined;

  static {
    readIpc = (client) => client.ipc;
    readPendingBriefWaits = (client) => client.pendingBriefWaits;
  }

  constructor(ipc: IPCClient, declaredKind?: DeclaredClientKind) {
    this.ipc = ipc;
    this.declaredKind = declaredKind;
  }

  async close(): Promise<void> {
    // `disconnect()` fails pending calls but runs no close handler, so the agent brief waits —
    // which are not calls — are failed here, with the transport's own message.
    const waits = [...this.pendingBriefWaits];
    this.pendingBriefWaits.clear();
    await this.ipc.disconnect();
    for (const fail of waits) fail(new Error("IPC disconnected"));
  }
}
