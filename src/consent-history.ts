/**
 * `audit.consentHistory` (Nimbus Phase 8.5): the owner's past consent decisions, newest first,
 * paged by an exclusive `{ id }` cursor. Served only to a connection that declared `cli`, `ui` or
 * `editor` ({@link NimbusClientOptions.kind}); an undeclared one is refused with
 * `ERR_AUDIT_FORBIDDEN_CLIENT`. No action payload is returned, only the decision.
 */

import { arr, IpcResponseError, num, record, str } from "./validate.js";

/** A consent decision's outcome; `standing_approved` is an approval a standing rule gave. */
export type ConsentDecisionStatus = "approved" | "rejected" | "standing_approved";

/** Who answered, as the gateway recorded it; `null` for an old or unrecognised record. */
export type RecordedAnswerSource = "human" | "auto" | "script" | "unknown" | "delegate" | "remote";

/** Parameters for {@link NimbusClient.auditConsentHistory}. */
export type ConsentHistoryParams = {
  /** The `nextCursor` of the previous page. */
  cursor?: { id: number };
  /** 1 to 100; default 100. */
  limit?: number;
  /** Inclusive lower bound on the decision time (ms since epoch). */
  sinceMs?: number;
  /** Inclusive upper bound; must be at least `sinceMs`. */
  untilMs?: number;
  decision?: ConsentDecisionStatus;
};

export type ConsentDecision = {
  auditId: number;
  actionType: string;
  decision: ConsentDecisionStatus;
  answerSource: RecordedAnswerSource | null;
  timestamp: number;
};

/** One page; `nextCursor` is set exactly when `hasMore` is true. */
export type ConsentHistoryPage = {
  decisions: ConsentDecision[];
  hasMore: boolean;
  nextCursor: { id: number } | null;
};

const DECISIONS: ReadonlySet<string> = new Set(["approved", "rejected", "standing_approved"]);
const SOURCES: ReadonlySet<string> = new Set([
  "human",
  "auto",
  "script",
  "unknown",
  "delegate",
  "remote",
]);

export function consentHistoryWireParams(params: ConsentHistoryParams): Record<string, unknown> {
  return {
    cursor: params.cursor === undefined ? undefined : { id: params.cursor.id },
    limit: params.limit,
    sinceMs: params.sinceMs,
    untilMs: params.untilMs,
    decision: params.decision,
  };
}

export function validateConsentHistory(method: string, v: unknown): ConsentHistoryPage {
  const o = record(method, v);
  const decisions = arr(method, o["decisions"]).map((raw): ConsentDecision => {
    const d = record(method, raw);
    const decision = str(method, d, "decision");
    if (!DECISIONS.has(decision)) {
      throw new IpcResponseError(method, `unknown decision "${decision}"`);
    }
    const source = d["answerSource"];
    if (source !== null && typeof source !== "string") {
      throw new IpcResponseError(method, `"answerSource" must be a string or null`);
    }
    return {
      auditId: num(method, d, "auditId"),
      actionType: str(method, d, "actionType"),
      decision: decision as ConsentDecisionStatus,
      // A source this client does not know reads as null, as the gateway reads an unrecorded one.
      answerSource:
        source !== null && SOURCES.has(source) ? (source as RecordedAnswerSource) : null,
      timestamp: num(method, d, "timestamp"),
    };
  });
  const hasMore = o["hasMore"];
  if (typeof hasMore !== "boolean") {
    throw new IpcResponseError(method, `"hasMore" must be a boolean`);
  }
  const next = o["nextCursor"];
  const nextCursor = next === null ? null : { id: num(method, record(method, next), "id") };
  if (hasMore !== (nextCursor !== null)) {
    throw new IpcResponseError(method, `"nextCursor" must be set exactly when "hasMore" is true`);
  }
  return { decisions, hasMore, nextCursor };
}
