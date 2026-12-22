/** Types for the audit log (`audit.*`). */

/**
 * Result of {@link NimbusClient.auditVerify}: an audit-chain hash-chain
 * verify pass. Mirrors the Gateway's `AuditVerifyResult` (`db/audit-verify.ts`).
 */
export type AuditVerifyResult = {
  ok: boolean;
  verifiedRows: number;
  lastVerifiedId: number;
  /** Row id where the chain first broke, when `ok === false`. */
  firstBreakAtId?: number;
  reason?: string;
};

/**
 * Parameters for {@link NimbusClient.auditVerify}.
 *
 * When `full` is omitted or `false`, the Gateway verifies only the rows
 * appended since the last verified watermark and, on success, ADVANCES that
 * watermark (`LocalIndex.setAuditVerifiedThroughId`) — so calling this with
 * the defaults has a side effect on the Gateway: a second incremental call
 * right after a successful one verifies zero new rows. Pass `full: true` for
 * an idempotent whole-chain verify.
 */
export type AuditVerifyParams = {
  full?: boolean;
};

/**
 * Audit-log summary counts, as returned by {@link NimbusClient.auditGetSummary}.
 * Mirrors `LocalIndex.getAuditSummary()` (`index/local-index.ts`).
 */
export type AuditSummary = {
  /** Row count by `hitl_status` (e.g. "approved" | "rejected" | "not_required"). */
  byOutcome: Record<string, number>;
  /** Row count by the action-type prefix before its first `.`. */
  byService: Record<string, number>;
  total: number;
};

/**
 * A single logged tool call, as returned by {@link NimbusClient.auditToolCalls}.
 * Mirrors the Gateway's `ToolCallLogReadEntry` (`db/tool-call-log.ts`).
 */
export type ToolCallLogEntry = {
  id: number;
  sessionId: string | null;
  toolId: string;
  service: string;
  calledAt: number;
  durationMs: number;
  resultEnvelope: string;
  status: "ok" | "error";
  /** Redacted params (or the loss-visible `{ truncated: true }` sentinel), or `null`. */
  params: unknown;
};

/** Parameters for {@link NimbusClient.auditToolCalls}. */
export type AuditToolCallsParams = {
  /** Lower bound (inclusive) on `calledAt`, epoch ms. */
  since?: number;
  /** Upper bound (inclusive) on `calledAt`, epoch ms. */
  until?: number;
  /** Max rows. The Gateway clamps to 1..1000; default 100. */
  limit?: number;
  /**
   * Restrict to one session. An empty string (`""`) is a distinct filter
   * meaning "calls with no session" (`session_id IS NULL`), not "unset".
   */
  sessionId?: string;
  toolId?: string;
  status?: "ok" | "error";
  /** Opaque pagination cursor from a previous page's `nextCursor`. */
  cursor?: { calledAt: number; id: number };
};

/** Result of {@link NimbusClient.auditToolCalls}. */
export type AuditToolCallsResult = {
  toolCalls: ToolCallLogEntry[];
  hasMore: boolean;
  nextCursor: { calledAt: number; id: number } | null;
};
