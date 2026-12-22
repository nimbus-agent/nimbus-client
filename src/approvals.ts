/**
 * The `approvals.*` namespace (Nimbus agent door): the owner's queue of action proposals that MCP
 * agents have submitted. Only the two reads, `approvals.list` and `approvals.get`, are typed here;
 * approving and declining are not exposed (they need a `cli` or `ui` connection and a human
 * consent answer, and an `editor` connection is read-only by design).
 *
 * Both calls need a connection opened with `kind` `cli`, `ui` or `editor` (a connection that
 * declared nothing, or `mcp`, is refused with `ERR_CAPTURE_FORBIDDEN_CLIENT`). **Both also write:**
 * before reading, the gateway expires any proposal whose time has run out (`proposed` to
 * `expired`) and writes an audit row for each one it expires. They reach no model, make no
 * connector call and run no proposal. The namespace is refused over the LAN.
 *
 * Source: `packages/gateway/src/ipc/approvals-rpc.ts` (`listView`, `getView`) and
 * `mcp-sink/capture-types.ts` (`CAPTURE_STATES`, `LabelSource`); the event in
 * `platform/assemble/approvals-changed-wiring.ts`.
 */

import { arr, bool, nullableNum, nullableStr, num, record, str, strArr } from "./validate.js";

/** Where a proposal's label came from: the agent declared it, or the agent kit supplied it. */
export type ApprovalLabelSource = "declared" | "kit";

/** A capture's state. The reads here return only action proposals, usually `proposed`. */
export type ApprovalState =
  | "live"
  | "proposed"
  | "accepted"
  | "rejected"
  | "revoked"
  | "executing"
  | "executed"
  | "failed"
  | "expired";

/** One proposal in {@link ApprovalsListResult}. Unknown keys pass through. */
export type ApprovalProposal = {
  id: string;
  actionType: string;
  /** The write row's wave (2, 3 or 4), or `null` for a user-MCP action type with no row. */
  wave: number | null;
  /** Whether approving this action asks the owner to type a confirmation. */
  typedConfirm: boolean;
  /** The agent's label, escaped by the gateway; `null` when it gave none. */
  label: string | null;
  labelSource: ApprovalLabelSource | (string & {});
  /** The agent's summary, escaped by the gateway. */
  summary: string;
  createdAt: number;
  expiresAt: number;
};

/**
 * The `approvals.changed` notification: the queue changed (a proposal arrived, was approved, declined or
 * lapsed). A count and the earliest expiry only, never a proposal's text; read the queue with
 * `approvalsList`. Sent after the change has committed, and only to connections of kind `cli`, `ui` or
 * `editor` — never broadcast. Gateway 12.14.0 or later; an older one never sends it, so keep a slow poll.
 */
export type ApprovalsChanged = {
  /** How many action proposals wait. */
  pending: number;
  /** When the earliest waiting proposal lapses (ms since epoch), or `null` when none wait. */
  nextExpiresAt: number | null;
};

export const APPROVALS_CHANGED_METHOD = "approvals.changed";

const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/**
 * The event's payload, or `null` when malformed. A notification has no caller to reject to, so a bad
 * one is dropped, never thrown.
 */
export function readApprovalsChanged(params: unknown): ApprovalsChanged | null {
  if (typeof params !== "object" || params === null || Array.isArray(params)) return null;
  const p = params as Record<string, unknown>;
  const pending = p["pending"];
  const next = p["nextExpiresAt"];
  if (!isCount(pending)) return null;
  if (next !== null && (typeof next !== "number" || !Number.isFinite(next))) return null;
  return { pending, nextExpiresAt: next };
}

/** Result of {@link NimbusClient.approvalsList}. Unknown keys pass through. */
export type ApprovalsListResult = { proposals: ApprovalProposal[] };

/** Result of {@link NimbusClient.approvalsGet}. Unknown keys pass through. */
export type ApprovalsGetResult = {
  id: string;
  state: ApprovalState | (string & {});
  actionType: string;
  wave: number | null;
  typedConfirm: boolean;
  label: string | null;
  labelSource: ApprovalLabelSource | (string & {});
  summary: string;
  createdAt: number;
  /** `null` when the row carries no expiry. */
  expiresAt: number | null;
  /** The agent's verbatim input, one display line each. */
  inputLines: string[];
  /** The gateway's reminder that the typed preview and the target's state appear on approval. */
  note: string;
};

export function validateApprovalsList(method: string, v: unknown): ApprovalsListResult {
  const o = record(method, v);
  return {
    ...o,
    proposals: arr(method, o["proposals"]).map((p) => {
      const r = record(method, p);
      return {
        ...r,
        id: str(method, r, "id"),
        actionType: str(method, r, "actionType"),
        wave: nullableNum(method, r, "wave"),
        typedConfirm: bool(method, r, "typedConfirm"),
        label: nullableStr(method, r, "label"),
        labelSource: str(method, r, "labelSource"),
        summary: str(method, r, "summary"),
        createdAt: num(method, r, "createdAt"),
        expiresAt: num(method, r, "expiresAt"),
      };
    }),
  };
}

export function validateApprovalsGet(method: string, v: unknown): ApprovalsGetResult {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    state: str(method, o, "state"),
    actionType: str(method, o, "actionType"),
    wave: nullableNum(method, o, "wave"),
    typedConfirm: bool(method, o, "typedConfirm"),
    label: nullableStr(method, o, "label"),
    labelSource: str(method, o, "labelSource"),
    summary: str(method, o, "summary"),
    createdAt: num(method, o, "createdAt"),
    expiresAt: nullableNum(method, o, "expiresAt"),
    inputLines: strArr(method, o, "inputLines"),
    note: str(method, o, "note"),
  };
}
