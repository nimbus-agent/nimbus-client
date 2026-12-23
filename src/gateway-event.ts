/**
 * The `gateway.event` notification: one envelope, `{ kind, ts, payload }`, for the gateway's
 * operational events, sent to every connection. Each kind this client types has its own subscriber.
 * An event says something changed; read what changed with the namespace's own method. None is
 * replayed after a reconnect, so a consumer still refreshes when it connects.
 *
 * Source: `packages/gateway/src/ipc/gateway-events.ts`.
 */

import type { BriefingFiredBy } from "./briefing.js";
import { isRecord } from "./validate/readers.js";

export const GATEWAY_EVENT_METHOD = "gateway.event";

export const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/**
 * The payload and time of a `gateway.event` of `kind`, or `null` when it is another kind or
 * malformed. A notification has no caller to reject to, so a bad one is dropped, never thrown.
 */
export function readGatewayEvent(
  params: unknown,
  kind: string,
): { ts: number; payload: Record<string, unknown> } | null {
  if (!isRecord(params) || params["kind"] !== kind) return null;
  const { ts, payload } = params;
  if (typeof ts !== "number" || !Number.isFinite(ts) || !isRecord(payload)) return null;
  return { ts, payload };
}

/**
 * An `incident.assembled` event: an incident record was created or got a new version. Never a title;
 * read the record with `incidentGet`. `ts` is when the gateway sent it (ms since epoch).
 */
export type IncidentAssembled = { recordId: string; version: number; status: string; ts: number };

export function readIncidentAssembled(params: unknown): IncidentAssembled | null {
  const ev = readGatewayEvent(params, "incident.assembled");
  if (ev === null) return null;
  const { recordId, version, status } = ev.payload;
  if (typeof recordId !== "string" || !isCount(version) || typeof status !== "string") return null;
  return { recordId, version, status, ts: ev.ts };
}

/**
 * A `briefing.ready` event: a briefing was composed. Read it with `briefingGet(runId)`. `ts` is when
 * the gateway sent it (ms since epoch).
 */
export type BriefingReady = {
  runId: string;
  /** An unknown value is kept as its string. */
  firedBy: BriefingFiredBy | (string & {});
  /** Numbers and fixed words only, never a title or a sender. */
  headline: string;
  /** Per-section counts. Entries that are not finite numbers are left out; `{}` when none are sent. */
  counts: Record<string, number>;
  ts: number;
};

export function readBriefingReady(params: unknown): BriefingReady | null {
  const ev = readGatewayEvent(params, "briefing.ready");
  if (ev === null) return null;
  const { runId, firedBy, headline, counts } = ev.payload;
  if (typeof runId !== "string" || typeof firedBy !== "string" || typeof headline !== "string") {
    return null;
  }
  // The news is that a briefing is ready, so unreadable counts do not drop it.
  const numbers = Object.entries(isRecord(counts) ? counts : {}).filter(
    (e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1]),
  );
  return { runId, firedBy, headline, counts: Object.fromEntries(numbers), ts: ev.ts };
}
