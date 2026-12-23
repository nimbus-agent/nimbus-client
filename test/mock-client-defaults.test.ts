import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { NO_EGRESS_COVERAGE } from "../src/nimbus-client.ts";
import { validatePrreviewRun } from "../src/prreview.ts";

/**
 * Exercises every `MockClient` stub with **no fixtures configured**.
 *
 * Each stub reads `fixturesOf(this).X ?? <default>`, so the default is a second
 * branch that nothing else reaches — `mock-client.ts` sat at 49% lines, which is
 * what failed the coverage gate on this wave.
 *
 * The defaults are worth pinning for their own sake: `new MockClient({})` is the
 * shape a scaffold or a downstream test gets for free, and a default that
 * contradicts the real wire shape (fabricated DORA numbers, a missing
 * `nextCursor`) teaches a consumer to write code that breaks against a live
 * Gateway.
 */

const c = new MockClient({});

describe("MockClient defaults — session.*", () => {
  test("append/recall/list/clear resolve without fixtures", async () => {
    expect(await c.sessionAppend({ sessionId: "s", chunkText: "t", role: "user" })).toEqual({
      ok: true,
    });
    expect((await c.sessionRecall({ sessionId: "s", query: "q" })).chunks).toEqual([]);
    expect((await c.sessionList()).sessions).toEqual([]);

    // `cleared` echoes WHICH session was dropped ("all" when unscoped); a default
    // omitting it would hide a field consumers branch on.
    expect(await c.sessionClear()).toEqual({ ok: true, cleared: "all" });
  });

  test("cancelStream and transcript defaults", async () => {
    expect(await c.cancelStream()).toEqual({ ok: true });
    const t = await c.getSessionTranscript({ sessionId: "s" });
    expect(t.turns).toEqual([]);
    expect(t.hasMore).toBe(false);
  });
});

describe("MockClient defaults — read surfaces are empty, not absent", () => {
  test("query/search/sql/audit-list", async () => {
    expect(await c.queryItems({})).toEqual({ items: [], meta: { limit: 0, total: 0 } });
    expect(await c.searchRanked()).toEqual([]);
    expect(await c.querySql("select 1")).toEqual({ rows: [] });
    expect(await c.auditList()).toEqual([]);
  });

  test("audit.*", async () => {
    expect(await c.auditVerify()).toEqual({ ok: true, verifiedRows: 0, lastVerifiedId: 0 });
    expect(await c.auditGetSummary()).toEqual({ byOutcome: {}, byService: {}, total: 0 });
    // null, not undefined — the wire distinguishes "no next page" from "absent".
    expect(await c.auditToolCalls()).toEqual({ toolCalls: [], hasMore: false, nextCursor: null });
  });

  test("egress.*", async () => {
    expect(await c.egressHead()).toEqual({ head: "", count: 0 });
    expect(await c.egressList()).toEqual({ rows: [] });
    expect(await c.egressVerify()).toEqual({ ok: true, verifiedRows: 0 });

    const prove = await c.egressProveWindow();
    expect(prove.rows).toEqual([]);
    // A fixture-less mock has observed nothing and must claim nothing.
    expect(prove.completeness.coverage).toEqual(NO_EGRESS_COVERAGE);
    expect(prove.completeness.indeterminate).toBe(true);
    expect(prove.completeness.outboundEgressEvents).toBe(0);
    expect(prove.verify.ok).toBe(true);
  });

  test("diagnostics", async () => {
    expect(await c.consentRespond({ requestId: "r", approved: true })).toEqual({ ok: true });
    expect((await c.gatewayPing()).version).toBe("mock");
    expect(await c.diagGetVersion()).toEqual({
      version: "mock",
      commit: null,
      buildId: null,
      uptimeMs: 0,
    });
    expect((await c.indexMetrics()).totalItems).toBe(0);
    // diagSnapshot embeds the same default metrics object.
    expect((await c.diagSnapshot()).index.totalItems).toBe(0);
    expect((await c.adminStatus()).identity.operatorValid).toBe(true);
  });
});

describe("MockClient defaults — metrics and preflight model NO DATA", () => {
  test("metrics.dora defaults to null values with a gap code, not invented numbers", async () => {
    const d = await c.metricsDora({ service: "svc" });
    // A live Gateway with no repos indexed returns exactly this: null value plus
    // the reason. Inventing a deploy frequency here would let a consumer ship
    // rendering code that never handles the real, common case.
    expect(d.metrics.deployment_frequency).toEqual({
      value: null,
      unit: "deploys_per_day",
      sample: 0,
      gap: "no_repos",
    });
    expect(d.metrics.mttr.value).toBeNull();
  });

  test("deploy.preflight default", async () => {
    const p = await c.deployPreflight({ service: "svc", targetRef: "HEAD" });
    expect(p.verdict).toBe("ok");
    expect(p.checks.failing_ci_runs).toEqual({ count: 0, findings: [], gap: "no_repos" });
  });
});

describe("MockClient defaults — connector.*", () => {
  test("reads default to empty, and status echoes the requested service", async () => {
    expect(await c.connectorListStatus()).toEqual([]);
    expect(await c.connectorHealthHistory({ service: "github" })).toEqual([]);

    const s = await c.connectorStatus({ serviceId: "github" });
    // Echoing the id matters: a fixed "mock" id would make a consumer's
    // "did I get the connector I asked for?" assertion pass vacuously.
    expect(s.serviceId).toBe("github");
    expect(s.status).toBe("ok");
  });

  test("mutating calls resolve ok", async () => {
    expect(await c.connectorPause({ serviceId: "github" })).toEqual({ ok: true });
    expect(await c.connectorResume({ serviceId: "github" })).toEqual({ ok: true });
    expect(await c.connectorSetInterval({ serviceId: "github", intervalMs: 60_000 })).toEqual({
      ok: true,
    });
    expect(await c.connectorSync({ serviceId: "github" })).toEqual({ ok: true });
  });

  test("setConfig reports null for fields the caller did not send", async () => {
    // null here means "not part of this request", NOT "cleared" — the real
    // Gateway response has the same ambiguity, so the mock must reproduce it.
    expect(await c.connectorSetConfig({ serviceId: "github", depth: "full" })).toEqual({
      service: "github",
      intervalMs: null,
      depth: "full",
      enabled: null,
    });
    // And the other way round: every field sent is echoed, the one omitted is null.
    expect(
      await c.connectorSetConfig({ serviceId: "slack", intervalMs: 900_000, enabled: false }),
    ).toEqual({ service: "slack", intervalMs: 900_000, depth: null, enabled: false });
  });

  test("auth default is the uniform cross-provider success shape", async () => {
    expect(await c.connectorAuth({ serviceId: "github", personalAccessToken: "x" })).toEqual({
      ok: true,
      serviceId: "github",
      scopesGranted: [],
    });
  });

  test("the HITL-gated pair defaults to APPROVED, not denied", async () => {
    // Defaulting to a rejection would make every unconfigured scaffold look like
    // a denied consent gate. Callers rehearsing the denial path configure the
    // fixture explicitly — asserted below.
    const add = await c.connectorAddMcp({ serviceId: "mcp_x", commandLine: "cmd" });
    expect(add).toEqual({ ok: true, serviceId: "mcp_x" });
    expect(await c.connectorRemove({ serviceId: "github" })).toEqual({
      ok: true,
      itemsDeleted: 0,
      vaultKeysRemoved: [],
    });
  });

  test("reindex echoes the requested depth and falls back to metadata_only", async () => {
    expect(await c.connectorReindex({ service: "github" })).toEqual({
      itemsAffected: 0,
      depth: "metadata_only",
      mode: "shallow",
    });
    expect((await c.connectorReindex({ service: "github", depth: "full" })).depth).toBe("full");
  });
});

describe("MockClient defaults — workflow.*", () => {
  test("list/save/delete/listRuns/run", async () => {
    expect(await c.workflowList()).toEqual({ workflows: [] });
    expect(await c.workflowSave({ name: "w", stepsJson: "[]" })).toEqual({ id: "mock-workflow" });
    expect(await c.workflowDelete({ name: "w" })).toEqual({ ok: true });
    expect(await c.workflowListRuns({ workflowName: "w", limit: 10 })).toEqual({ runs: [] });
  });

  test("run echoes dryRun so a dry-run rehearsal is distinguishable", async () => {
    expect(await c.workflowRun({ name: "w" })).toEqual({
      runId: "mock-run",
      status: "done",
      dryRun: false,
      stepResults: [],
    });
    expect((await c.workflowRun({ name: "w", dryRun: true })).dryRun).toBe(true);
  });

  test("a dry run reports the preview status, matching the Gateway", async () => {
    expect((await c.workflowRun({ name: "w", dryRun: true })).status).toBe("preview");
  });

  test("cancel reports a cancelled run by default", async () => {
    expect(await c.workflowCancel({ streamId: "s" })).toEqual({ cancelled: true });
  });
});

describe("MockClient — a configured fixture wins over the default", () => {
  test("fixture-backed connector and workflow methods", async () => {
    const m = new MockClient({
      connectorSyncStatuses: [],
      connectorHealthHistory: [
        {
          id: 1,
          connectorId: "github",
          fromState: null,
          toState: "degraded",
          reason: "429",
          occurredAtMs: 1,
        },
      ],
      connectorReindex: { itemsAffected: 7, depth: "full", mode: "deepen" },
      workflowRun: { runId: "run-1", dryRun: true, stepResults: [] },
      workflowListRuns: { runs: [] },
    });

    expect((await m.connectorHealthHistory({ service: "github" }))[0]?.toState).toBe("degraded");
    // The fixture wins even though the params say otherwise — params are ignored
    // once a fixture is set, which is what makes the double deterministic.
    expect(await m.connectorReindex({ service: "s", depth: "metadata_only" })).toEqual({
      itemsAffected: 7,
      depth: "full",
      mode: "deepen",
    });
    expect((await m.workflowRun({ name: "w", dryRun: false })).dryRun).toBe(true);
  });

  test("the gated pair can be configured to the DENIED shape", async () => {
    // The branch that matters: a caller must be able to rehearse a denied consent
    // gate without a live Gateway, or the denial path is untestable downstream.
    const denied = { status: "rejected" as const, reason: "User declined." };
    const m = new MockClient({ connectorRemove: denied, connectorAddMcp: denied });

    expect(await m.connectorRemove({ serviceId: "github" })).toEqual(denied);
    expect(await m.connectorAddMcp({ serviceId: "mcp_x", commandLine: "c" })).toEqual(denied);
  });
});

describe("MockClient defaults — services.*", () => {
  test("no services, and show resolves the null arm", async () => {
    expect(await c.servicesList()).toEqual({ services: [], matched: 0, notFetched: 0 });
    expect(await c.servicesShow("pay")).toEqual({ service: null });
  });
});

describe("MockClient defaults — flags.*", () => {
  test("no flags with an all-zero report, and show resolves the null arm", async () => {
    const out = await c.flagsList();
    expect(out.flags).toEqual([]);
    expect(out.matched).toBe(0);
    expect(out.report.stale).toBe(0);
    expect(await c.flagsShow("k")).toEqual({ flag: null });
  });
});

describe("MockClient defaults — prreview.*", () => {
  test("an empty brief for the given URL, through the real validator", async () => {
    const out = await c.prreviewRun({ url: "https://example.test/pr/1" });
    expect(out.markdown).toBe("");
    expect(out.brief.target.url).toBe("https://example.test/pr/1");
    expect(out.brief.reviewNotes).toBeNull();
    expect(validatePrreviewRun("t", out)).toEqual(out);
  });
});

describe("MockClient defaults — iac.*", () => {
  test("no findings", async () => {
    expect(await c.iacDriftLatest()).toEqual({ findings: [] });
  });
});

describe("MockClient defaults — security.*", () => {
  test("a mock-scan handle: zero findings, cancelled absent, cancel resolves false", async () => {
    const h = await c.securityScan();
    expect(h.jobId).toBe("mock-scan");
    const out = await h.done;
    expect(out.jobId).toBe("mock-scan");
    expect(out.findings).toEqual([]);
    expect(out.findings_count).toBe(0);
    expect("cancelled" in out).toBe(false);
    expect(await h.cancel()).toBe(false);
  });
});

describe("MockClient defaults — oncall.*", () => {
  test("now is no_data with no shifts; the handoff is an empty ok brief without records", async () => {
    const n = await c.oncallNow();
    expect(n.status).toBe("no_data");
    expect(n.shifts).toEqual([]);
    const h = await c.oncallHandoff();
    expect(h.status).toBe("ok");
    expect(h.events.total).toBe(0);
    expect("records" in h).toBe(false);
  });
});

describe("MockClient defaults — incident.*", () => {
  test("nothing stored: no_data, the null get arm, empty timeline, findings and proposals", async () => {
    expect((await c.incidentList()).status).toBe("no_data");
    expect(await c.incidentGet("x")).toEqual({ record: null, reason: "no_item" });
    expect((await c.incidentTimeline({ id: "x" })).events).toEqual([]);
    expect(await c.incidentFindings()).toEqual({ findings: [] });
    const p = await c.incidentProposals({ id: "x" });
    expect(p.proposals).toEqual([]);
    expect(p.advisory).toBe(false);
  });
});

describe("MockClient defaults — approvals.*", () => {
  test("an empty queue and an expired detail carrying the id", async () => {
    expect(await c.approvalsList()).toEqual({ proposals: [] });
    const g = await c.approvalsGet("cap_9");
    expect(g.id).toBe("cap_9");
    expect(g.state).toBe("expired");
    expect(g.inputLines).toEqual([]);
  });
});

describe("MockClient defaults — registry.*", () => {
  test("no registries, no results, and a bare info entry for either arm", async () => {
    expect(await c.registryList()).toEqual({ registries: [] });
    expect(await c.registrySearch({ query: "x" })).toEqual({ results: [], errors: [] });
    expect(await c.registryInfo({ id: "x", reportOnly: true })).toEqual({
      registry: "mock",
      id: "x",
      reportUrl: null,
    });
    const full = await c.registryInfo({ id: "x" });
    expect("versions" in full && full.versions).toEqual([]);
  });
});

describe("MockClient defaults — standing.*", () => {
  test("no rules, fires or suggestions, and a live empty rule carrying the id", async () => {
    expect(await c.standingList()).toEqual({ rules: [] });
    expect(await c.standingFires()).toEqual({ fires: [] });
    expect(await c.standingSuggestions()).toEqual({ suggestions: [] });
    const r = (await c.standingShow("sr_x")).rule;
    expect(r.id).toBe("sr_x");
    expect(r.state).toBe("live");
    expect(r.scope).toEqual({});
    expect(r.window).toBeNull();
  });
});

describe("MockClient defaults — memory.* and tribal.*", () => {
  test("episodic memory off with nothing retained, and no clusters", async () => {
    expect(await c.memoryList()).toEqual({
      enabled: false,
      retentionDays: 0,
      pendingTurns: 0,
      total: 0,
      memories: [],
    });
    expect(await c.tribalList()).toEqual([]);
  });
});

describe("MockClient defaults — cost.*", () => {
  test("costWhy is the empty arm", async () => {
    const out = await c.costWhy({ target: "x" });
    expect(out.empty).toBe(true);
    expect(out.context).toEqual([]);
    expect(out.range.fromDay).toBe("1970-01-01");
  });
});

describe("MockClient defaults — share.*", () => {
  test("nothing created, listed, received or removed; not-a-share verify; an empty replay", async () => {
    expect(await c.shareCreate({ sessionId: "s" })).toEqual({ status: "rejected" });
    expect(await c.shareList()).toEqual({ shares: [] });
    expect(await c.shareInbox()).toEqual({ inbox: [], invalid: [] });
    expect(await c.shareGet("h")).toEqual({ share: null });
    expect(await c.sharePubkey()).toEqual({ pubkey: "" });
    expect((await c.shareVerify({ bytesB64: "" })).ok).toBe(false);
    const r = await c.shareReplay({ input: "x" });
    expect(r.verify.ok).toBe(true);
    expect(r.report.steps).toEqual([]);
    expect(r.report.summary.total).toBe(0);
    expect(await c.sharePrune()).toEqual({ removed: 0 });
  });
});

describe("MockClient defaults — people.*", () => {
  test("an unknown person is null", async () => {
    expect(await c.peopleGet("p1")).toBeNull();
  });
  test("a search matches nobody", async () => {
    expect(await c.peopleSearch({ query: "a" })).toEqual([]);
  });
});

describe("MockClient defaults — briefing.*", () => {
  test("no run yet, an empty list, a disabled status, and get echoes the id", async () => {
    expect((await c.briefingLatest()).run).toBeNull();
    expect((await c.briefingList()).runs).toEqual([]);
    const s = await c.briefingStatus();
    expect(s.enabled).toBe(false);
    expect(s.lastRun).toBeNull();
    expect((await c.briefingGet("b1")).run.id).toBe("b1");
  });
});

describe("MockClient defaults — tour.*", () => {
  test("the plan is empty", async () => {
    const p = await c.tourPlan();
    expect(p.steps).toEqual([]);
    expect(p.more).toEqual([]);
    expect(p.skipped).toEqual([]);
  });
});
