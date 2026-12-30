import { expect } from "bun:test";
import { ipcOf, pendingWaitsOf } from "../src/nimbus-client/core.ts";
import { NimbusClient } from "../src/nimbus-client.ts";
import { serveNdjson, tempEndpoint } from "./_socket-harness.ts";

/** Acknowledge the request without sending a terminal event, or hold the acknowledgement. */
export async function waitingClient(reply?: object, notification?: object) {
  const received = Promise.withResolvers<void>();
  const server = await serveNdjson(tempEndpoint("nimbus-wait"), (line, write) => {
    const { id } = JSON.parse(line) as { id: string };
    if (reply !== undefined) write(`${JSON.stringify({ jsonrpc: "2.0", id, result: reply })}\n`);
    if (notification !== undefined)
      write(`${JSON.stringify({ jsonrpc: "2.0", ...notification })}\n`);
    received.resolve();
  });
  const client = await NimbusClient.open({ socketPath: server.endpoint });
  const ipc = ipcOf(client) as unknown as {
    notifHandlers: Map<string, unknown>;
    closeHandlers: Set<unknown>;
  };
  // The proving transport keeps its own close handler for the life of the connection.
  const initialCloseHandlers = ipc.closeHandlers.size;
  const expectNoWaits = (): void => {
    expect(pendingWaitsOf(client).size).toBe(0);
    expect(ipc.notifHandlers.size).toBe(0);
    expect(ipc.closeHandlers.size).toBe(initialCloseHandlers);
  };
  return { client, received: received.promise, expectNoWaits };
}

export async function within<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Notification wait did not settle")), 2000);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
