// Wire samples more than one of the validate test files reads.

export const INDEX_METRICS = {
  itemCountByService: { github: 1 },
  totalItems: 1,
  indexSizeBytes: 10,
  embeddingCoveragePercent: 100,
  lastSuccessfulSyncByConnector: { github: 1, gmail: null },
  queryLatencyP50Ms: 1,
  queryLatencyP95Ms: 2,
  queryLatencyP99Ms: 3,
};

export const DIAG_SNAPSHOT_WIRE = {
  gateway: { version: "0.22.0", uptimeMs: 10 },
  connectorHealth: [{ connectorId: "github", state: "healthy", backoffAttempt: 0 }],
  index: INDEX_METRICS,
  hitl: { pendingConsentRequests: 1 },
  watchers: [{ id: "w1", name: "n", enabled: true, lastFiredAtMs: null }],
  auditLogTail: [{ id: 1 }],
  extensions: { disabled_pre_t2: 0, signature_disabled_count: 0 },
  sandbox: {
    platform_capabilities: { network: "per_host", reason: null },
    linux_helper: { available: true, reason: null },
    stale_rules_count: 0,
  },
};

export const GATEWAY_STATUS_WIRE = {
  policy: { signatureValid: true, pendingRestart: false, source: "anchor" },
  peers: [{ peerId: "p1", reachable: true }],
  connectors: [{ id: "c1", enabled: true, blockedByPolicy: false, health: "healthy" }],
  namespaces: [{ name: "ns", subscribers: 1 }],
  audit: { chainLength: 1, lastHash: "h", appendRate1h: 0 },
  hitl: { pendingApprovals: 0, pendingQuorum: 0 },
  identity: { operatorValid: true },
  syncFreshnessMs: 5,
};

export const ROW = {
  id: 1,
  timestamp: 1000,
  sourceType: "gmail",
  sourceId: "abc",
  destination: "github",
  method: "POST",
  payloadSummary: "…",
  hitlStatus: "approved",
  resultStatus: "authorized",
  rowHash: "h1",
  prevHash: "h0",
};

export const DORA_METRIC_VALUE = { value: 1, unit: "deploys_per_day", sample: 10, gap: null };

export const DORA_WIRE = {
  service: "checkout",
  since_ms: 2_592_000_000,
  computed_at: "2026-07-22T00:00:00.000Z",
  metrics: {
    deployment_frequency: DORA_METRIC_VALUE,
    lead_time_for_changes: { value: 3600, unit: "seconds_median", sample: 10, gap: null },
    change_failure_rate: { value: 0.1, unit: "ratio", sample: 10, gap: "low_sample" },
    mttr: { value: null, unit: "seconds_median", sample: 0, gap: "no_pagerduty_mapping" },
  },
};

export const PREFLIGHT_WIRE = {
  service: "checkout",
  target_ref: "main",
  computed_at: "2026-07-22T00:00:00.000Z",
  verdict: "ok" as const,
  checks: {
    active_p1_incidents: { count: 0, findings: [], gap: null },
    failing_ci_runs: { count: 0, findings: [], gap: null },
    merge_conflicts: { count: 0, findings: [], gap: null },
  },
};
