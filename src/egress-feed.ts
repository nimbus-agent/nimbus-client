/**
 * The `egress.appended` gateway event (Nimbus Phase 8.5), delivered as a `gateway.event`
 * notification `{ kind: "egress.appended", ts, payload: { headId, rowCount } }` to every connection.
 *
 * It says the ledger moved, not what was added: `headId` is the newest row's id and `rowCount` is
 * the WHOLE ledger's row count, not the number of new rows. The gateway coalesces appends into
 * 250 ms windows and sends one only when `headId` changed. Read the rows with `egressList`.
 */

/** One `egress.appended` event. `ts` is when the gateway sent it (ms since epoch). */
export type EgressAppended = { headId: number; rowCount: number; ts: number };

export const GATEWAY_EVENT_METHOD = "gateway.event";

const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/**
 * The event in a `gateway.event` notification, or `null` when it is another kind or malformed. A
 * notification has no caller to reject to, so a bad one is dropped, never thrown.
 */
export function readEgressAppended(params: unknown): EgressAppended | null {
  if (typeof params !== "object" || params === null) return null;
  const p = params as Record<string, unknown>;
  if (p["kind"] !== "egress.appended") return null;
  const ts = p["ts"];
  const payload = p["payload"];
  if (typeof ts !== "number" || !Number.isFinite(ts)) return null;
  if (typeof payload !== "object" || payload === null) return null;
  const { headId, rowCount } = payload as Record<string, unknown>;
  if (!isCount(headId) || !isCount(rowCount)) return null;
  return { headId, rowCount, ts };
}
