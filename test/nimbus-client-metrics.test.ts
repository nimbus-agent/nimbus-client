// DORA metrics and the pre-deploy preflight through the client.

import { describe, expect, test } from "bun:test";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

describe("NimbusClient method dispatch", () => {
  test("metricsDora forwards service/since and validates a fully-populated result", async () => {
    const ipc = new FakeIpc([
      {
        service: "checkout",
        since_ms: 2_592_000_000,
        computed_at: "2026-07-22T00:00:00.000Z",
        metrics: {
          deployment_frequency: { value: 2.5, unit: "deploys_per_day", sample: 40, gap: null },
          lead_time_for_changes: { value: 3600, unit: "seconds_median", sample: 40, gap: null },
          change_failure_rate: { value: 0.05, unit: "ratio", sample: 40, gap: null },
          mttr: { value: 900, unit: "seconds_median", sample: 40, gap: null },
        },
      },
    ]);
    const result = await makeClient(ipc).metricsDora({ service: "checkout", since: "7d" });
    expect(ipc.calls[0]).toEqual({
      method: "metrics.dora",
      params: { service: "checkout", since: "7d" },
    });
    expect(result.metrics.deployment_frequency).toEqual({
      value: 2.5,
      unit: "deploys_per_day",
      sample: 40,
      gap: null,
    });
  });

  test("metricsDora with an unconfigured service returns null values with a gap code, not a rejection", async () => {
    // Mirrors the Gateway's unconfiguredEnvelope() — an unknown service id
    // resolves successfully rather than the RPC rejecting.
    const ipc = new FakeIpc([
      {
        service: "unknown-service",
        since_ms: 2_592_000_000,
        computed_at: "2026-07-22T00:00:00.000Z",
        metrics: {
          deployment_frequency: {
            value: null,
            unit: "deploys_per_day",
            sample: 0,
            gap: "no_repos",
          },
          lead_time_for_changes: {
            value: null,
            unit: "seconds_median",
            sample: 0,
            gap: "no_repos",
          },
          change_failure_rate: { value: null, unit: "ratio", sample: 0, gap: "no_repos" },
          mttr: { value: null, unit: "seconds_median", sample: 0, gap: "no_repos" },
        },
      },
    ]);
    const result = await makeClient(ipc).metricsDora({ service: "unknown-service" });
    expect(result.metrics.deployment_frequency.value).toBeNull();
    expect(result.metrics.deployment_frequency.gap).toBe("no_repos");
    expect(result.metrics.mttr).toEqual({
      value: null,
      unit: "seconds_median",
      sample: 0,
      gap: "no_repos",
    });
  });

  test("deployPreflight forwards service/target_ref/max_findings and validates findings", async () => {
    const ipc = new FakeIpc([
      {
        service: "checkout",
        target_ref: "refs/heads/main",
        computed_at: "2026-07-22T00:00:00.000Z",
        verdict: "warn",
        checks: {
          active_p1_incidents: {
            count: 1,
            findings: [
              {
                id: "PD1",
                title: "Checkout down",
                status: "triggered",
                severity: "critical",
                opened_at_ms: 100,
                pagerduty_service_id: "svc-1",
                url: "https://pagerduty.example/incidents/PD1",
              },
            ],
            gap: null,
          },
          failing_ci_runs: {
            count: 1,
            findings: [
              {
                id: "run-1",
                title: "CI",
                conclusion: "failure",
                modified_at_ms: 200,
                branch: "main",
                head_sha: "abc123",
                url: null,
              },
            ],
            gap: null,
          },
          merge_conflicts: {
            count: 1,
            findings: [
              {
                id: "pr-1",
                title: "PR",
                number: 42,
                mergeable_state: "dirty",
                modified_at_ms: 300,
                url: "https://github.example/pr/42",
              },
            ],
            gap: null,
          },
        },
      },
    ]);
    const result = await makeClient(ipc).deployPreflight({
      service: "checkout",
      targetRef: "refs/heads/main",
      maxFindings: 5,
    });
    expect(ipc.calls[0]).toEqual({
      method: "deploy.preflight",
      params: { service: "checkout", target_ref: "refs/heads/main", max_findings: 5 },
    });
    expect(result.verdict).toBe("warn");
    expect(result.checks.active_p1_incidents.findings[0]?.status).toBe("triggered");
    expect(result.checks.failing_ci_runs.findings[0]?.head_sha).toBe("abc123");
    expect(result.checks.merge_conflicts.findings[0]?.number).toBe(42);
  });

  test("deployPreflight with an unconfigured service returns verdict ok with gap codes", async () => {
    const ipc = new FakeIpc([
      {
        service: "unknown-service",
        target_ref: "main",
        computed_at: "2026-07-22T00:00:00.000Z",
        verdict: "ok",
        checks: {
          active_p1_incidents: { count: 0, findings: [], gap: "no_pagerduty_mapping" },
          failing_ci_runs: { count: 0, findings: [], gap: "no_repos" },
          merge_conflicts: { count: 0, findings: [], gap: "no_repos" },
        },
      },
    ]);
    const result = await makeClient(ipc).deployPreflight({
      service: "unknown-service",
      targetRef: "main",
    });
    expect(result.verdict).toBe("ok");
    expect(result.checks.active_p1_incidents).toEqual({
      count: 0,
      findings: [],
      gap: "no_pagerduty_mapping",
    });
  });
});
