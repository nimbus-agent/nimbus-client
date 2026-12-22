/** Guards for DORA metrics and the pre-deploy preflight. */

import type {
  CiFinding,
  DeployPreflightResult,
  DeployRisk,
  DeployRiskFactor,
  DoraGap,
  DoraMetricsResult,
  DoraMetricValue,
  IncidentFinding,
  PreflightCheck,
  PreflightGap,
  PrFinding,
} from "../metrics.js";
import { arr, bool, IpcResponseError, num, record, str } from "./readers.js";

const DORA_GAP_VALUES = new Set<string>([
  "no_pagerduty_mapping",
  "no_repos",
  "no_deployment_data",
  "low_sample",
  "approximate_lead_time",
  "mixed_source",
]);

function validateDoraGap(method: string, v: unknown, field: string): DoraGap {
  if (v === null) return null;
  if (typeof v === "string" && DORA_GAP_VALUES.has(v)) return v as DoraGap;
  throw new IpcResponseError(method, `"${field}" must be a recognised DORA gap code or null`);
}

function validateDoraMetricValue(method: string, v: unknown, field: string): DoraMetricValue {
  const o = record(method, v);
  const value = o["value"];
  if (value !== null && (typeof value !== "number" || !Number.isFinite(value))) {
    throw new IpcResponseError(method, `"${field}.value" must be a number or null`);
  }
  return {
    value,
    unit: str(method, o, "unit"),
    sample: num(method, o, "sample"),
    gap: validateDoraGap(method, o["gap"], `${field}.gap`),
  };
}

/**
 * Result of `metrics.dora`. A `value: null` metric (no deployment data, an
 * unconfigured service, etc.) is a valid, expected response — not rejected.
 */
export function validateDoraMetrics(method: string, v: unknown): DoraMetricsResult {
  const o = record(method, v);
  const metrics = record(method, o["metrics"]);
  return {
    service: str(method, o, "service"),
    since_ms: num(method, o, "since_ms"),
    computed_at: str(method, o, "computed_at"),
    metrics: {
      deployment_frequency: validateDoraMetricValue(
        method,
        metrics["deployment_frequency"],
        "deployment_frequency",
      ),
      lead_time_for_changes: validateDoraMetricValue(
        method,
        metrics["lead_time_for_changes"],
        "lead_time_for_changes",
      ),
      change_failure_rate: validateDoraMetricValue(
        method,
        metrics["change_failure_rate"],
        "change_failure_rate",
      ),
      mttr: validateDoraMetricValue(method, metrics["mttr"], "mttr"),
    },
  };
}

/**
 * The gap codes gateway 12.7.4 sends (`packages/gateway/src/preflight/preflight.ts`). Not a
 * gate: a code outside it is kept as its string (spec D3), so a newer gateway's gap reaches
 * the caller instead of failing the whole result, as the old four-value set did for
 * `unknown_service`. It documents what is known, and the tests pin it.
 */
export const PREFLIGHT_GAP_VALUES: ReadonlySet<string> = new Set<string>([
  "unknown_service",
  "no_pagerduty_mapping",
  "no_repos",
  "unknown_mergeable_state",
  "pagerduty_urgency_without_priority",
  "ci_not_evaluable",
]);

function validatePreflightGap(method: string, v: unknown, field: string): PreflightGap {
  if (v === null || typeof v === "string") return v;
  throw new IpcResponseError(method, `"${field}" must be a gap code string or null`);
}

function optUrl(method: string, o: Record<string, unknown>, field: string): string | null {
  const url = o["url"];
  if (url !== null && typeof url !== "string") {
    throw new IpcResponseError(method, `${field} "url" must be a string or null`);
  }
  return url;
}

function validateIncidentFinding(method: string, v: unknown): IncidentFinding {
  const o = record(method, v);
  // Known | string (D3): a state a newer gateway adds must not reject the whole result.
  const status = o["status"];
  if (typeof status !== "string") {
    throw new IpcResponseError(method, `incident finding "status" must be a string`);
  }
  return {
    ...o,
    id: str(method, o, "id"),
    title: str(method, o, "title"),
    status,
    severity: str(method, o, "severity"),
    opened_at_ms: num(method, o, "opened_at_ms"),
    pagerduty_service_id: str(method, o, "pagerduty_service_id"),
    url: optUrl(method, o, "incident finding"),
  };
}

function validateCiFinding(method: string, v: unknown): CiFinding {
  const o = record(method, v);
  // Known | string (D3): a conclusion a newer gateway adds must not reject the whole result.
  const conclusion = o["conclusion"];
  if (typeof conclusion !== "string") {
    throw new IpcResponseError(method, `ci finding "conclusion" must be a string`);
  }
  const headSha = o["head_sha"];
  if (headSha !== null && typeof headSha !== "string") {
    throw new IpcResponseError(method, `ci finding "head_sha" must be a string or null`);
  }
  return {
    ...o,
    id: str(method, o, "id"),
    title: str(method, o, "title"),
    conclusion,
    modified_at_ms: num(method, o, "modified_at_ms"),
    branch: str(method, o, "branch"),
    head_sha: headSha,
    url: optUrl(method, o, "ci finding"),
  };
}

function validatePrFinding(method: string, v: unknown): PrFinding {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    title: str(method, o, "title"),
    number: num(method, o, "number"),
    mergeable_state: str(method, o, "mergeable_state"),
    modified_at_ms: num(method, o, "modified_at_ms"),
    url: optUrl(method, o, "pr finding"),
  };
}

function validatePreflightCheck<F>(
  method: string,
  v: unknown,
  field: string,
  validateFinding: (method: string, v: unknown) => F,
): PreflightCheck<F> {
  const o = record(method, v);
  return {
    ...o,
    count: num(method, o, "count"),
    findings: arr(method, o["findings"]).map((f) => validateFinding(method, f)),
    gap: validatePreflightGap(method, o["gap"], `${field}.gap`),
  };
}

function validateDeployRiskFactor(method: string, v: unknown): DeployRiskFactor {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    level: str(method, o, "level"),
    evidence: str(method, o, "evidence"),
    known: bool(method, o, "known"),
  };
}

/** The optional `risk` block: absent → no key; present → every documented field checked. */
function validateDeployRisk(method: string, v: unknown): DeployRisk {
  const o = record(method, v);
  const failAt = o["fail_at"];
  if (failAt !== null && typeof failAt !== "string") {
    throw new IpcResponseError(method, `risk "fail_at" must be a string or null`);
  }
  return {
    ...o,
    level: str(method, o, "level"),
    why: str(method, o, "why"),
    factors: arr(method, o["factors"]).map((f) => validateDeployRiskFactor(method, f)),
    advisory: bool(method, o, "advisory"),
    fail_at: failAt,
    verdict_escalated: bool(method, o, "verdict_escalated"),
  };
}

/**
 * Result of `deploy.preflight`. A check that could not run arrives with
 * `count: 0` and a gap code, and is a valid result, not a rejection.
 *
 * Pass-through (spec D3): every documented field is checked, and keys this client does not
 * document survive at every level — so a gateway's additive field reaches the caller.
 */
export function validateDeployPreflight(method: string, v: unknown): DeployPreflightResult {
  const o = record(method, v);
  // The deliberate exception to D3's "unknown enum member kept as its string": `verdict` IS
  // the decision, and an unknown verdict must not read as one, so it stays a strict enum.
  const verdict = o["verdict"];
  if (verdict !== "ok" && verdict !== "warn") {
    throw new IpcResponseError(method, `"verdict" must be "ok" or "warn"`);
  }
  const checks = record(method, o["checks"]);
  const risk = o["risk"];
  return {
    ...o,
    service: str(method, o, "service"),
    target_ref: str(method, o, "target_ref"),
    computed_at: str(method, o, "computed_at"),
    verdict,
    checks: {
      ...checks,
      active_p1_incidents: validatePreflightCheck(
        method,
        checks["active_p1_incidents"],
        "active_p1_incidents",
        validateIncidentFinding,
      ),
      failing_ci_runs: validatePreflightCheck(
        method,
        checks["failing_ci_runs"],
        "failing_ci_runs",
        validateCiFinding,
      ),
      merge_conflicts: validatePreflightCheck(
        method,
        checks["merge_conflicts"],
        "merge_conflicts",
        validatePrFinding,
      ),
    },
    ...(risk === undefined ? {} : { risk: validateDeployRisk(method, risk) }),
  };
}
