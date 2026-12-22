/** Guards for shares the gateway holds: created, listed, fetched and received. */

import {
  arr,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strArr,
} from "../validate.js";
import type {
  ShareBody,
  ShareCreateResult,
  ShareFile,
  ShareGetResult,
  ShareInboxInvalidRow,
  ShareInboxResult,
  ShareInboxRow,
  ShareListResult,
  SharePubkeyResult,
  ShareRecord,
} from "./types.js";

/**
 * `status` is closed on purpose, a deliberate exception to keeping unknown enum members (D3): it
 * decides whether `contentHash` is required, and an unknown value cannot be narrowed safely. An
 * `IpcResponseError` from here does NOT mean nothing was created: the gateway may already have
 * signed, persisted and delivered the share. Check `share.list` rather than blindly retrying.
 */
export function validateShareCreate(method: string, v: unknown): ShareCreateResult {
  const o = record(method, v);
  const status = o["status"];
  if (status === "rejected") return { ...o, status: "rejected" };
  if (status !== "ok") throw new IpcResponseError(method, '"status" must be "ok" or "rejected"');
  const delivered = o["delivered"];
  if (delivered !== undefined && typeof delivered !== "boolean") {
    throw new IpcResponseError(method, '"delivered" must be a boolean when present');
  }
  const out = { ...o, status: "ok" as const, contentHash: str(method, o, "contentHash") };
  return delivered === undefined ? out : { ...out, delivered };
}

function shareRecord(method: string, v: unknown): ShareRecord {
  const o = record(method, v);
  return {
    ...o,
    id: num(method, o, "id"),
    contentHash: str(method, o, "contentHash"),
    kind: str(method, o, "kind"),
    sessionId: nullableStr(method, o, "sessionId"),
    createdAt: num(method, o, "createdAt"),
    expiresAt: nullableNum(method, o, "expiresAt"),
    redactionSet: strArr(method, o, "redactionSet"),
    provenance: o["provenance"],
    bodyJson: str(method, o, "bodyJson"),
    sigJson: str(method, o, "sigJson"),
    sink: str(method, o, "sink"),
  };
}

export function validateShareList(method: string, v: unknown): ShareListResult {
  const o = record(method, v);
  return { ...o, shares: arr(method, o["shares"]).map((s) => shareRecord(method, s)) };
}

export function validateShareGet(method: string, v: unknown): ShareGetResult {
  const o = record(method, v);
  const s = o["share"];
  return { ...o, share: s === null ? null : shareRecord(method, s) };
}

export function origin(method: string, v: unknown): { label: string; pubkey: string } {
  const o = record(method, v);
  return { ...o, label: str(method, o, "label"), pubkey: str(method, o, "pubkey") };
}

function shareBody(method: string, v: unknown): ShareBody {
  const o = record(method, v);
  const out: ShareBody = {
    ...o,
    kind: str(method, o, "kind"),
    sessionId: str(method, o, "sessionId"),
    createdAt: num(method, o, "createdAt"),
    expiresAt: nullableNum(method, o, "expiresAt"),
    redactionSet: strArr(method, o, "redactionSet"),
    origin: origin(method, o["origin"]),
  };
  if (o["turns"] !== undefined) {
    out.turns = arr(method, o["turns"]).map((t) => {
      const r = record(method, t);
      return {
        ...r,
        role: str(method, r, "role"),
        text: str(method, r, "text"),
        timestamp: num(method, r, "timestamp"),
      };
    });
  }
  if (o["toolCalls"] !== undefined) {
    out.toolCalls = arr(method, o["toolCalls"]).map((t) => {
      const r = record(method, t);
      return {
        ...r,
        toolId: str(method, r, "toolId"),
        service: str(method, r, "service"),
        params: r["params"],
        status: str(method, r, "status"),
      };
    });
  }
  return out;
}

function shareFile(method: string, v: unknown): ShareFile {
  const o = record(method, v);
  const sig = record(method, o["sig"]);
  const fwd = record(method, o["forwarding"]);
  return {
    ...o,
    format: str(method, o, "format"),
    contentHash: str(method, o, "contentHash"),
    body: shareBody(method, o["body"]),
    sig: {
      ...sig,
      alg: str(method, sig, "alg"),
      pubkey: str(method, sig, "pubkey"),
      signature: str(method, sig, "signature"),
    },
    forwarding: {
      ...fwd,
      hops: num(method, fwd, "hops"),
      chain: arr(method, fwd["chain"]).map((h) => {
        const r = record(method, h);
        return {
          ...r,
          gatewayLabel: str(method, r, "gatewayLabel"),
          pubkey: str(method, r, "pubkey"),
          sig: str(method, r, "sig"),
        };
      }),
    },
  };
}

function inboxRow(method: string, x: unknown): ShareInboxRow {
  const r = record(method, x);
  return {
    ...r,
    id: num(method, r, "id"),
    recipientPubkey: str(method, r, "recipientPubkey"),
    contentHash: str(method, r, "contentHash"),
    direction: str(method, r, "direction"),
    share: shareFile(method, r["share"]),
    originLabel: str(method, r, "originLabel"),
    hops: num(method, r, "hops"),
    receivedAt: num(method, r, "receivedAt"),
    status: str(method, r, "status"),
  };
}

/**
 * Strict on the envelope (an object with an `inbox` array); per row, lenient: a row that fails
 * validation (an `IpcResponseError`) is reported in `invalid` with its error and raw value, never
 * dropped silently. Any other error is rethrown.
 */
export function validateShareInbox(method: string, v: unknown): ShareInboxResult {
  const o = record(method, v);
  const inbox: ShareInboxRow[] = [];
  const invalid: ShareInboxInvalidRow[] = [];
  for (const x of arr(method, o["inbox"])) {
    try {
      inbox.push(inboxRow(method, x));
    } catch (e) {
      // Only a validation failure is the row's fault; anything else is a bug, not peer data.
      if (!(e instanceof IpcResponseError)) throw e;
      const rawId =
        typeof x === "object" && x !== null ? (x as Record<string, unknown>)["id"] : undefined;
      const id = typeof rawId === "number" && Number.isFinite(rawId) ? rawId : null;
      invalid.push({ id, error: e.message, raw: x });
    }
  }
  return { ...o, inbox, invalid };
}

export function validateSharePubkey(method: string, v: unknown): SharePubkeyResult {
  const o = record(method, v);
  return { ...o, pubkey: str(method, o, "pubkey") };
}
