/**
 * The `egress.appended` gateway event (Nimbus Phase 8.5), delivered as a `gateway.event`
 * notification `{ kind: "egress.appended", ts, payload: { headId, rowCount } }` to every connection.
 *
 * It says the ledger moved, not what was added: `headId` is the newest row's id and `rowCount` is
 * the WHOLE ledger's row count, not the number of new rows. The gateway coalesces appends into
 * 250 ms windows and sends one only when `headId` changed. Read the rows with `egressList`.
 */

import { isCount, readGatewayEvent } from "./gateway-event.js";

/** One `egress.appended` event. `ts` is when the gateway sent it (ms since epoch). */
export type EgressAppended = { headId: number; rowCount: number; ts: number };

/**
 * The event in a `gateway.event` notification, or `null` when it is another kind or malformed. A
 * notification has no caller to reject to, so a bad one is dropped, never thrown.
 */
export function readEgressAppended(params: unknown): EgressAppended | null {
  const ev = readGatewayEvent(params, "egress.appended");
  if (ev === null) return null;
  const { headId, rowCount } = ev.payload;
  if (!isCount(headId) || !isCount(rowCount)) return null;
  return { headId, rowCount, ts: ev.ts };
}
