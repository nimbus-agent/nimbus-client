/** Types and vocabularies for the egress ledger (`egress.*`). */

/**
 * A single row of the append-only, BLAKE3-chained egress ledger.
 * Mirrors the Gateway's `EgressRow` shape (`egress/egress-verify.ts`).
 * The ledger records every gated outbound action before it dispatches.
 */
export type EgressRow = {
  id: number;
  timestamp: number;
  sourceType: string;
  sourceId: string | null;
  /** `serviceOf()` prefix of the action type — never a raw URL. */
  destination: string;
  method: string;
  /** Redacted, ≤256-byte debugging summary — NOT a security boundary. */
  payloadSummary: string;
  /** `"approved" | "not_required" | "rejected" | "standing_approved"` (the last by a standing rule). */
  hitlStatus: string;
  /** `"authorized" | "blocked"`. */
  resultStatus: string;
  rowHash: string;
  prevHash: string;
};

/** Parameters for {@link NimbusClient.egressList}. */
export type EgressListParams = {
  /** Lower bound (inclusive) on row `timestamp`, epoch ms. */
  since?: number;
  /** Upper bound (inclusive) on row `timestamp`, epoch ms. */
  until?: number;
  /** Max rows. The Gateway clamps to 1..5000; default 1000. */
  limit?: number;
};

/** Result of {@link NimbusClient.egressList}. */
export type EgressListResult = {
  rows: EgressRow[];
};

/** Result of {@link NimbusClient.egressHead}: ledger head hash + row count. */
export type EgressHead = {
  head: string;
  count: number;
};

/**
 * Result of {@link NimbusClient.egressVerify}: an offline, timing-safe
 * BLAKE3-chain verification over the whole ledger.
 */
export type EgressVerifyResult = {
  ok: boolean;
  verifiedRows: number;
  /** Row id where the chain first broke, when `ok === false`. */
  brokenAt?: number;
  reason?: string;
};

/**
 * The egress-bearing source classes a gateway can observe.
 *
 * Mirrors `COVERAGE_CLASSES` in the gateway's `egress/egress-coverage.ts`. Kept
 * in the same key-sorted order, because that order is the canonical string a
 * gateway hashes into a boot marker's `source_id` — a client that reordered
 * them would be describing a different vector than the one on the wire.
 *
 * The list grows with the gateway. A class that the connected gateway does not
 * report, because it is older, reads as `"none"`.
 */
export const EGRESS_COVERAGE_CLASSES = [
  "browser",
  "chatops",
  "clip_fetch",
  "credential",
  "http",
  "iac_cost",
  "mcp",
  "model",
  "peer",
  "registry",
  "session",
  "share",
  "sync",
  "task",
  "tool",
] as const;
export type EgressCoverageClass = (typeof EGRESS_COVERAGE_CLASSES)[number];

/** How completely one class was observed. Ordered weakest-first. */
export const EGRESS_GRANULARITIES = ["none", "per-run", "per-call"] as const;
export type EgressGranularity = (typeof EGRESS_GRANULARITIES)[number];

/** Per-class record of what the binaries writing into a window were built to observe. */
export type EgressCoverageVector = Readonly<Record<EgressCoverageClass, EgressGranularity>>;

/**
 * The vector that claims nothing: every class `"none"`.
 *
 * Exported because it is the correct default in three separate places — the
 * validator's fallback, the mock client's fixture-less response, and a
 * consumer's own "gateway unreachable" state — and a hand-written literal in
 * each is three chances to omit a class as the set grows.
 */
export const NO_EGRESS_COVERAGE: EgressCoverageVector = Object.freeze({
  browser: "none",
  chatops: "none",
  clip_fetch: "none",
  credential: "none",
  http: "none",
  iac_cost: "none",
  mcp: "none",
  model: "none",
  peer: "none",
  registry: "none",
  session: "none",
  share: "none",
  sync: "none",
  task: "none",
  tool: "none",
});

/**
 * Completeness attached to a prove-window result.
 *
 * **Breaking change in 0.16.0:** the scalar `tier: "authorized-actions"` field is
 * gone, replaced by the per-class `coverage` vector plus `indeterminate`.
 *
 * One string could not describe a binary observing several classes at different
 * granularities, and it silently stopped being true as the gateway grew from one
 * non-`none` class to four (`task`, then `mcp`, `http`, `sync`). The gateway had
 * been emitting `coverage`/`indeterminate` alongside `tier` for several releases
 * — but 0.15.x *rejected* any response lacking `tier`, and that rejection is what
 * made removing it a major rather than a quiet cleanup.
 */
export type EgressCompleteness = {
  /** What the binaries writing into this window were built to observe. */
  coverage: EgressCoverageVector;
  outboundEgressEvents: number;
  /**
   * True when the count cannot be relied on: no boot marker covers the window,
   * so there is no evidence any class was being observed. Never present a bare
   * zero to a user in this state — report it as indeterminate.
   */
  indeterminate: boolean;
};

/** An optional signed receipt over a prove-window (Ed25519, share keypair). */
export type EgressReceipt = {
  sigB64: string;
  pubkeyB64: string;
  digest: string;
};

/** Parameters for {@link NimbusClient.egressProveWindow}. */
export type EgressProveWindowParams = {
  /** Lower bound (inclusive) on the window, epoch ms. */
  since?: number;
  /** Upper bound (inclusive) on the window, epoch ms. */
  until?: number;
  /** When true, attach a signed `receipt` over the window digest. */
  sign?: boolean;
};

/** Result of {@link NimbusClient.egressProveWindow}. */
export type EgressProveWindowResult = {
  rows: EgressRow[];
  completeness: EgressCompleteness;
  /** Whole-ledger verify — the window claim is only sound if this is `ok`. */
  verify: EgressVerifyResult;
  receipt?: EgressReceipt;
};
