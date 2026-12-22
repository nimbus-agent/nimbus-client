// Guards for DORA metrics and the pre-deploy preflight.

import { describe, expect, test } from "bun:test";
import {
  IpcResponseError,
  PREFLIGHT_GAP_VALUES,
  validateDeployPreflight,
  validateDoraMetrics,
} from "../src/validate.ts";
import { DORA_METRIC_VALUE, DORA_WIRE, PREFLIGHT_WIRE } from "./_validate-wire.ts";

describe("validate — happy paths", () => {
  test("validateDoraMetrics accepts a fully-populated result with mixed gap codes", () => {
    const out = validateDoraMetrics("metrics.dora", DORA_WIRE);
    expect(out.metrics.deployment_frequency).toEqual(DORA_METRIC_VALUE);
    expect(out.metrics.change_failure_rate.gap).toBe("low_sample");
  });

  test("validateDoraMetrics accepts the unconfigured-service envelope (all null values)", () => {
    const wire = {
      service: "unknown",
      since_ms: 2_592_000_000,
      computed_at: "2026-07-22T00:00:00.000Z",
      metrics: {
        deployment_frequency: { value: null, unit: "deploys_per_day", sample: 0, gap: "no_repos" },
        lead_time_for_changes: { value: null, unit: "seconds_median", sample: 0, gap: "no_repos" },
        change_failure_rate: { value: null, unit: "ratio", sample: 0, gap: "no_repos" },
        mttr: { value: null, unit: "seconds_median", sample: 0, gap: "no_repos" },
      },
    };
    const out = validateDoraMetrics("metrics.dora", wire);
    expect(out.metrics.deployment_frequency.value).toBeNull();
    expect(out.metrics.mttr.gap).toBe("no_repos");
  });

  test("validateDeployPreflight accepts an empty-findings ok verdict", () => {
    const out = validateDeployPreflight("deploy.preflight", PREFLIGHT_WIRE);
    expect(out.verdict).toBe("ok");
    expect(out.checks.active_p1_incidents).toEqual({ count: 0, findings: [], gap: null });
  });

  test("validateDeployPreflight accepts warn verdict with populated findings and null urls", () => {
    const wire = {
      ...PREFLIGHT_WIRE,
      verdict: "warn",
      checks: {
        active_p1_incidents: {
          count: 1,
          findings: [
            {
              id: "PD1",
              title: "t",
              status: "acknowledged",
              severity: "critical",
              opened_at_ms: 1,
              pagerduty_service_id: "svc",
              url: null,
            },
          ],
          gap: null,
        },
        failing_ci_runs: {
          count: 1,
          findings: [
            {
              id: "r1",
              title: "t",
              conclusion: "cancelled",
              modified_at_ms: 1,
              branch: "main",
              head_sha: null,
              url: null,
            },
          ],
          gap: null,
        },
        merge_conflicts: {
          count: 1,
          findings: [
            {
              id: "pr1",
              title: "t",
              number: 1,
              mergeable_state: "dirty",
              modified_at_ms: 1,
              url: null,
            },
          ],
          gap: null,
        },
      },
    };
    const out = validateDeployPreflight("deploy.preflight", wire);
    expect(out.verdict).toBe("warn");
    expect(out.checks.active_p1_incidents.findings[0]?.status).toBe("acknowledged");
    expect(out.checks.failing_ci_runs.findings[0]?.conclusion).toBe("cancelled");
    expect(out.checks.merge_conflicts.findings[0]?.mergeable_state).toBe("dirty");
  });
});

describe("validate — rejections throw IpcResponseError", () => {
  test("validateDoraMetrics rejects an unrecognised gap code (defends against a defanged check)", () => {
    expect(() =>
      validateDoraMetrics("metrics.dora", {
        ...DORA_WIRE,
        metrics: {
          ...DORA_WIRE.metrics,
          deployment_frequency: { ...DORA_METRIC_VALUE, gap: "bogus" },
        },
      }),
    ).toThrow(/must be a recognised DORA gap code or null/);
  });

  test("validateDoraMetrics rejects a non-number/non-null metric value", () => {
    expect(() =>
      validateDoraMetrics("metrics.dora", {
        ...DORA_WIRE,
        metrics: {
          ...DORA_WIRE.metrics,
          deployment_frequency: { ...DORA_METRIC_VALUE, value: "2.5" },
        },
      }),
    ).toThrow(/"deployment_frequency.value" must be a number or null/);
  });

  test("validateDoraMetrics rejects a missing metrics object", () => {
    expect(() => validateDoraMetrics("metrics.dora", { service: "x" })).toThrow(
      /expected an object/,
    );
  });

  test("validateDeployPreflight rejects an invalid verdict", () => {
    expect(() =>
      validateDeployPreflight("deploy.preflight", { ...PREFLIGHT_WIRE, verdict: "fail" }),
    ).toThrow(/"verdict" must be "ok" or "warn"/);
  });

  test("validateDeployPreflight rejects a gap that is neither a string nor null", () => {
    for (const gap of [7, true, {}, undefined]) {
      expect(() =>
        validateDeployPreflight("deploy.preflight", {
          ...PREFLIGHT_WIRE,
          checks: {
            ...PREFLIGHT_WIRE.checks,
            active_p1_incidents: { count: 0, findings: [], gap },
          },
        }),
      ).toThrow(/active_p1_incidents\.gap" must be a gap code string or null/);
    }
  });

  test("validateDeployPreflight keeps an unknown incident status and CI conclusion", () => {
    const incident = {
      id: "PD1",
      title: "t",
      status: "resolved",
      severity: "critical",
      opened_at_ms: 1,
      pagerduty_service_id: "svc",
      url: null,
    };
    const run = {
      id: "r1",
      title: "t",
      conclusion: "action_required",
      modified_at_ms: 1,
      branch: "main",
      head_sha: null,
      url: null,
    };
    const out = validateDeployPreflight("deploy.preflight", {
      ...PREFLIGHT_WIRE,
      checks: {
        ...PREFLIGHT_WIRE.checks,
        active_p1_incidents: { count: 1, findings: [incident], gap: null },
        failing_ci_runs: { count: 1, findings: [run], gap: null },
      },
    });
    expect(out.checks.active_p1_incidents.findings[0]?.status).toBe("resolved");
    expect(out.checks.failing_ci_runs.findings[0]?.conclusion).toBe("action_required");
  });

  test("validateDeployPreflight rejects a non-string incident status or CI conclusion", () => {
    for (const status of [null, 1, undefined]) {
      expect(() =>
        validateDeployPreflight("deploy.preflight", {
          ...PREFLIGHT_WIRE,
          checks: {
            ...PREFLIGHT_WIRE.checks,
            active_p1_incidents: {
              count: 1,
              findings: [
                {
                  id: "PD1",
                  title: "t",
                  status,
                  severity: "critical",
                  opened_at_ms: 1,
                  pagerduty_service_id: "svc",
                  url: null,
                },
              ],
              gap: null,
            },
          },
        }),
      ).toThrow(/incident finding "status" must be a string/);
    }
    for (const conclusion of [null, 1, undefined]) {
      expect(() =>
        validateDeployPreflight("deploy.preflight", {
          ...PREFLIGHT_WIRE,
          checks: {
            ...PREFLIGHT_WIRE.checks,
            failing_ci_runs: {
              count: 1,
              findings: [
                {
                  id: "r1",
                  title: "t",
                  conclusion,
                  modified_at_ms: 1,
                  branch: "main",
                  head_sha: null,
                  url: null,
                },
              ],
              gap: null,
            },
          },
        }),
      ).toThrow(/ci finding "conclusion" must be a string/);
    }
  });

  test("validateDeployPreflight rejects a non-string/non-null finding head_sha", () => {
    expect(() =>
      validateDeployPreflight("deploy.preflight", {
        ...PREFLIGHT_WIRE,
        checks: {
          ...PREFLIGHT_WIRE.checks,
          failing_ci_runs: {
            count: 1,
            findings: [
              {
                id: "r1",
                title: "t",
                conclusion: "failure",
                modified_at_ms: 1,
                branch: "main",
                head_sha: 7,
                url: null,
              },
            ],
            gap: null,
          },
        },
      }),
    ).toThrow(/ci finding "head_sha" must be a string or null/);
  });

  test("validateDeployPreflight rejects a non-string/non-null finding url", () => {
    expect(() =>
      validateDeployPreflight("deploy.preflight", {
        ...PREFLIGHT_WIRE,
        checks: {
          ...PREFLIGHT_WIRE.checks,
          merge_conflicts: {
            count: 1,
            findings: [
              {
                id: "pr1",
                title: "t",
                number: 1,
                mergeable_state: "dirty",
                modified_at_ms: 1,
                url: 7,
              },
            ],
            gap: null,
          },
        },
      }),
    ).toThrow(/"url" must be a string or null/);
  });
});

describe("validateDeployPreflight — gateway 12.7.4 gaps and risk (pass-through)", () => {
  const M = "deploy.preflight";
  const withGap = (gap: string): unknown => ({
    ...PREFLIGHT_WIRE,
    checks: {
      active_p1_incidents: { count: 0, findings: [], gap },
      failing_ci_runs: { count: 0, findings: [], gap },
      merge_conflicts: { count: 0, findings: [], gap },
    },
  });
  const RISK = {
    level: "elevated",
    why: "Elevated risk, driven by time_of_week: inside a quiet window.",
    factors: [
      { id: "system_state", level: "low", evidence: "no open incident", known: true },
      { id: "oncall_coverage", level: "unknown", evidence: "no shift data", known: false },
    ],
    advisory: true,
    fail_at: null,
    verdict_escalated: false,
  };

  test("the known gap set is the gateway's six", () => {
    expect([...PREFLIGHT_GAP_VALUES].sort()).toEqual([
      "ci_not_evaluable",
      "no_pagerduty_mapping",
      "no_repos",
      "pagerduty_urgency_without_priority",
      "unknown_mergeable_state",
      "unknown_service",
    ]);
  });

  test("unknown_service and ci_not_evaluable validate", () => {
    for (const gap of ["unknown_service", "ci_not_evaluable"]) {
      const out = validateDeployPreflight(M, withGap(gap));
      expect(out.checks.active_p1_incidents.gap).toBe(gap);
      expect(out.checks.failing_ci_runs.gap).toBe(gap);
      expect(out.checks.merge_conflicts.gap).toBe(gap);
    }
  });

  test("an unknown gap string is kept, not rejected", () => {
    const out = validateDeployPreflight(M, withGap("a_gap_from_a_newer_gateway"));
    expect(out.checks.merge_conflicts.gap).toBe("a_gap_from_a_newer_gateway");
  });

  test("risk absent validates, with no risk key", () => {
    const out = validateDeployPreflight(M, PREFLIGHT_WIRE);
    expect("risk" in out).toBe(false);
  });

  test("risk present and well-formed is returned", () => {
    const out = validateDeployPreflight(M, { ...PREFLIGHT_WIRE, risk: RISK });
    expect(out.risk).toEqual(RISK);
    const escalated = validateDeployPreflight(M, {
      ...PREFLIGHT_WIRE,
      verdict: "warn",
      risk: { ...RISK, level: "high", fail_at: "high", verdict_escalated: true },
    });
    expect(escalated.risk?.fail_at).toBe("high");
    expect(escalated.risk?.verdict_escalated).toBe(true);
  });

  test("risk with an unknown level, factor id or fail_at keeps the string", () => {
    const out = validateDeployPreflight(M, {
      ...PREFLIGHT_WIRE,
      risk: {
        ...RISK,
        level: "severe",
        fail_at: "severe",
        factors: [{ id: "moon_phase", level: "severe", evidence: "full", known: true }],
      },
    });
    expect(out.risk?.level).toBe("severe");
    expect(out.risk?.fail_at).toBe("severe");
    expect(out.risk?.factors[0]?.id).toBe("moon_phase");
  });

  test("risk with a mistyped field throws", () => {
    const bad: Record<string, unknown>[] = [
      { ...RISK, level: 3 },
      { ...RISK, why: null },
      { ...RISK, factors: "none" },
      { ...RISK, factors: [{ ...RISK.factors[0], known: "yes" }] },
      { ...RISK, factors: [{ ...RISK.factors[0], evidence: undefined }] },
      { ...RISK, factors: [null] },
      { ...RISK, advisory: "true" },
      { ...RISK, fail_at: 1 },
      { ...RISK, verdict_escalated: undefined },
    ];
    for (const risk of bad) {
      expect(() => validateDeployPreflight(M, { ...PREFLIGHT_WIRE, risk })).toThrow(
        IpcResponseError,
      );
    }
    for (const risk of [null, "elevated", []]) {
      expect(() => validateDeployPreflight(M, { ...PREFLIGHT_WIRE, risk })).toThrow(
        IpcResponseError,
      );
    }
  });

  test("unknown keys survive at every level", () => {
    const wire = {
      ...PREFLIGHT_WIRE,
      future_top: { x: 1 },
      checks: {
        ...PREFLIGHT_WIRE.checks,
        future_check: { count: 1 },
        merge_conflicts: {
          count: 1,
          gap: null,
          future_in_check: "c",
          findings: [
            {
              id: "pr:1",
              title: "t",
              number: 1,
              mergeable_state: "dirty",
              modified_at_ms: 1,
              url: null,
              future_in_finding: true,
            },
          ],
        },
      },
      risk: {
        ...RISK,
        future_in_risk: 2,
        factors: [{ ...RISK.factors[0], future_in_factor: "f" }],
      },
    };
    const out = validateDeployPreflight(M, wire) as unknown as Record<string, unknown>;
    expect(out).toEqual(wire);
  });
});
