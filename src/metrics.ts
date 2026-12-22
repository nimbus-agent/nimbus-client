/** Types for DORA metrics and the pre-deploy preflight (`metrics.dora`, `deploy.preflight`). */

/**
 * A gap code attached to a DORA metric when it could not be fully computed
 * (missing config, low sample size, etc.) — `null` when the metric is
 * unqualified. Mirrors the Gateway's `DoraGap` (`metrics/dora.ts`).
 */
export type DoraGap =
  | null
  | "no_pagerduty_mapping"
  | "no_repos"
  | "no_deployment_data"
  | "low_sample"
  | "approximate_lead_time"
  | "mixed_source";

/**
 * A single DORA metric value. `value` is `null` when the service has no
 * data for the window (or is unconfigured) — this is a normal, expected
 * response shape, not an error. Mirrors the Gateway's `DoraMetricValue`
 * (`metrics/dora.ts`).
 */
export type DoraMetricValue = {
  value: number | null;
  unit: string;
  sample: number;
  gap: DoraGap;
};

/** Parameters for {@link NimbusClient.metricsDora}. */
export type MetricsDoraParams = {
  service: string;
  /** `\d+(d|h)` duration string, e.g. `"7d"` or `"24h"`. The Gateway default is `"30d"`. */
  since?: string;
};

/**
 * Result of {@link NimbusClient.metricsDora}. Field names mirror the wire
 * shape verbatim (snake_case) — the Gateway does not camelCase this
 * response, so a translated copy here would be the thing that drifts.
 * Mirrors the Gateway's `DoraMetricsResult` (`metrics/dora.ts`).
 *
 * An unconfigured service still resolves successfully: every metric comes
 * back with `value: null` and a `gap` code (`"no_repos"` for the frequency
 * metric, matching whatever placeholder the Gateway's
 * `unconfiguredEnvelope()` uses) rather than the call rejecting.
 */
export type DoraMetricsResult = {
  service: string;
  since_ms: number;
  computed_at: string;
  metrics: {
    deployment_frequency: DoraMetricValue;
    lead_time_for_changes: DoraMetricValue;
    change_failure_rate: DoraMetricValue;
    mttr: DoraMetricValue;
  };
};

/**
 * A gap code attached to a `deploy.preflight` check when it could not be
 * fully evaluated — `null` when unqualified. Mirrors the Gateway's
 * `PreflightGap` (`packages/gateway/src/preflight/preflight.ts`, gateway 12.7.4):
 *
 * - `unknown_service` — the service id is configured nowhere, so no check could run
 *   (distinct from `no_repos`: the service exists and has no repos bound). Declared by
 *   the gateway but not emitted over IPC at 12.7.4: there an unknown service is refused
 *   with a `-32602` JSON-RPC error before any result exists.
 * - `ci_not_evaluable` — a CI provider bound to the service cannot be judged by this
 *   check (Jenkins, CircleCI, Bitbucket). Disclosure only; the verdict is unchanged.
 *
 * A code this client does not know is kept as its string, never a reason to reject the
 * whole result: a newer gateway's gap still reaches the caller.
 */
export type PreflightGap =
  | null
  | "unknown_service"
  | "no_pagerduty_mapping"
  | "no_repos"
  | "unknown_mergeable_state"
  | "pagerduty_urgency_without_priority"
  | "ci_not_evaluable"
  | (string & {});

/**
 * An active-incident finding in a `deploy.preflight` result. Not the radar's finding: that is
 * {@link IncidentRadarFinding}, from `incident.findings`.
 */
export type IncidentFinding = {
  id: string;
  title: string;
  /** A state this client does not know is kept as its string. */
  status: "triggered" | "acknowledged" | (string & {});
  severity: string;
  opened_at_ms: number;
  pagerduty_service_id: string;
  url: string | null;
};

/** A failing-CI-run finding in a `deploy.preflight` result. */
export type CiFinding = {
  id: string;
  title: string;
  /** A conclusion this client does not know is kept as its string. */
  conclusion: "failure" | "cancelled" | "timed_out" | (string & {});
  modified_at_ms: number;
  branch: string;
  head_sha: string | null;
  url: string | null;
};

/** A merge-conflict finding in a `deploy.preflight` result. */
export type PrFinding = {
  id: string;
  title: string;
  number: number;
  mergeable_state: string;
  modified_at_ms: number;
  url: string | null;
};

/** One `deploy.preflight` check: a count, its findings, and a gap code. Mirrors `PreflightCheck<F>`. */
export type PreflightCheck<F> = {
  count: number;
  findings: readonly F[];
  gap: PreflightGap;
};

/** Parameters for {@link NimbusClient.deployPreflight}. */
export type DeployPreflightParams = {
  service: string;
  targetRef: string;
  /** The Gateway clamps to 1..50; default 10. */
  maxFindings?: number;
};

/** A deploy-risk level. `unknown`: no factor could be evaluated. Mirrors `RiskResultLevel`. */
export type DeployRiskLevel = "low" | "elevated" | "high" | "unknown" | (string & {});

/** Which deploy-risk factor a {@link DeployRiskFactor} reports. Mirrors `RiskFactorId`. */
export type DeployRiskFactorId =
  | "system_state"
  | "change_velocity"
  | "oncall_coverage"
  | "time_of_week"
  | (string & {});

/** The owner's `[preflight.risk] fail_at`. Mirrors `RiskFailAt`. */
export type DeployRiskFailAt = "elevated" | "high" | (string & {});

/**
 * One factor of the deploy-risk block, with its evidence. Mirrors the Gateway's `RiskFactor`
 * (`packages/gateway/src/preflight/deploy-risk.ts`, gateway 12.7.4).
 */
export type DeployRiskFactor = {
  id: DeployRiskFactorId;
  level: DeployRiskLevel;
  evidence: string;
  /** False when the index could not answer; `level` is then `unknown` and never counts. */
  known: boolean;
};

/**
 * The advisory deploy-risk block of a `deploy.preflight` result. Mirrors the Gateway's
 * `DeployRisk` (`packages/gateway/src/preflight/deploy-risk.ts`, gateway 12.7.4):
 * deterministic, computed from the local index only, no model and no network.
 */
export type DeployRisk = {
  /** The maximum over the KNOWN factors; `unknown` when none is known. */
  level: DeployRiskLevel;
  why: string;
  factors: DeployRiskFactor[];
  /** Always `true` from the gateway: the block is a warning to read, not a decision. */
  advisory: boolean;
  /** `[preflight.risk] fail_at`, or `null` when the risk can never change the verdict. */
  fail_at: DeployRiskFailAt | null;
  /** True only when `fail_at` was reached AND the checks alone had said `ok` (verdict is then `warn`). */
  verdict_escalated: boolean;
};

/**
 * Result of {@link NimbusClient.deployPreflight}. Field names mirror the
 * wire shape verbatim (snake_case), same rationale as {@link DoraMetricsResult}.
 * Mirrors the Gateway's `DeployPreflightResult` (`packages/gateway/src/preflight/preflight.ts`).
 *
 * A check that could not run resolves with `count: 0` and a gap code rather than
 * the call rejecting. (A service id configured nowhere is refused by the gateway
 * with `-32602` before any result exists; see {@link NimbusClient.deployPreflight}.)
 *
 * Keys this client does not document are passed through untouched, at every level.
 */
export type DeployPreflightResult = {
  service: string;
  target_ref: string;
  computed_at: string;
  verdict: "ok" | "warn";
  checks: {
    active_p1_incidents: PreflightCheck<IncidentFinding>;
    failing_ci_runs: PreflightCheck<CiFinding>;
    merge_conflicts: PreflightCheck<PrFinding>;
  };
  /**
   * The advisory deploy-risk block (gateway Phase 17). Absent from a gateway that predates it,
   * or when the gateway computed none. It changes `verdict` only via `verdict_escalated`.
   */
  risk?: DeployRisk;
};
