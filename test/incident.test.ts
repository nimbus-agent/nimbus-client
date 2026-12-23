import { describe, expect, test } from "bun:test";

import {
  validateIncidentFindings,
  validateIncidentGet,
  validateIncidentList,
  validateIncidentProposals,
  validateIncidentTimeline,
} from "../src/incident.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `incident-rpc.ts` returns.
type R = Record<string, unknown>;

const summary = (over: R = {}): R => ({
  id: "r1",
  triggerItemId: "pagerduty:1",
  triggerService: "pagerduty",
  service: null,
  title: "t",
  severity: null,
  status: "open",
  openedAtMs: 1,
  version: 1,
  assembledAtMs: 2,
  checkedAtMs: 3,
  ...over,
});

const list = (over: R = {}): R => ({
  status: "ok",
  records: [summary()],
  sources: [{ service: "pagerduty", connected: true, lastSyncMs: null }],
  ...over,
});

const detail = (over: R = {}): R => ({
  summary: summary(),
  record: { schema: "v1" },
  markdown: "# t",
  versions: [{ version: 1, assembledAtMs: 2, sha256: "ab" }],
  triggerStillIndexed: true,
  cascade: null,
  ...over,
});

const evidence = (over: R = {}): R => ({
  rule: "r",
  items: ["i"],
  blast: { service: null, environment: "prod", dependents: [], dependentsTruncated: false },
  confidence: { terms: [{ name: "n", weight: 1, met: true }], total: 1 },
  dryRun: "predicted",
  target: "app",
  ...over,
});

const prop = (over: R = {}): R => ({
  id: "p1",
  kind: "rollback_deploy",
  toolId: "argocd.rollback",
  input: { app: "x" },
  evidence: evidence(),
  confidence: 0.5,
  reversibility: "reversible",
  irreversibleReason: null,
  status: "proposed",
  createdAtMs: 1,
  expiresAtMs: 2,
  actionId: null,
  undoStatus: null,
  undoable: false,
  dryRun: "predicted",
  ...over,
});

const proposals = (over: R = {}): R => ({
  recordId: "r1",
  version: 1,
  advisory: false,
  proposals: [prop()],
  unavailable: [{ kind: "flag_revert", code: "flag_no_history", reason: "none" }],
  ...over,
});

const member = (over: R = {}): R => ({
  recordId: "r1",
  role: "root",
  reason: { kind: "declared_dependency", dependents: 1 },
  ...over,
});

const group = (over: R = {}): R => ({
  root: "r1",
  members: [
    member({ title: "t", source: "pagerduty", service: null, openedAtMs: 1 }),
    member({
      recordId: "r2",
      role: "downstream",
      reason: { kind: "declared_dependency", path: ["web", "pay"] },
    }),
  ],
  reachCapped: false,
  relation: "declared",
  relationLabel: "ranked by declared depends_on",
  ...over,
});

const standing = (over: R = {}): R => ({
  status: "ok",
  role: "root",
  rootRecordId: "r1",
  group: group(),
  truncated: false,
  markdown: "m",
  ...over,
});

const missingEach = (make: () => R, run: (r: R) => unknown): void => {
  for (const k of Object.keys(make())) {
    const r = make();
    delete r[k];
    expect(() => run(r)).toThrow(IpcResponseError);
  }
};

describe("validateIncidentList", () => {
  test("accepts a reply; groups stay absent unless sent", () => {
    const out = validateIncidentList("m", list({ extra: 1 }));
    expect(out.records[0]?.status).toBe("open");
    expect("groups" in out).toBe(false);
    expect((out as unknown as R)["extra"]).toBe(1);
    expect(validateIncidentList("m", list({ groups: null })).groups).toBeNull();
    const groups = [group({ future: 1 })];
    expect(validateIncidentList("m", list({ groups })).groups).toEqual(groups as never);
  });
  test("rejects malformed replies", () => {
    expect(() => validateIncidentList("m", undefined)).toThrow(IpcResponseError);
    missingEach(list, (r) => validateIncidentList("m", r));
    expect(() => validateIncidentList("m", list({ groups: "x" }))).toThrow(IpcResponseError);
    for (const k of Object.keys(summary())) {
      const s = summary();
      delete s[k];
      expect(() => validateIncidentList("m", list({ records: [s] }))).toThrow(IpcResponseError);
    }
    expect(() => validateIncidentList("m", list({ sources: [{ service: "p" }] }))).toThrow(
      IpcResponseError,
    );
  });
});

describe("validateIncidentGet", () => {
  test("the record arm", () => {
    const out = validateIncidentGet("m", {
      record: detail({ cascade: { status: "unavailable" } }),
    });
    if (out.record === null) throw new Error("expected record");
    expect(out.record.summary.id).toBe("r1");
    expect(out.record.cascade).toEqual({ status: "unavailable" });
    expect(out.record.record).toEqual({ schema: "v1" });
    const unparsed = validateIncidentGet("m", { record: detail({ record: null }) });
    expect(unparsed.record?.record).toBeNull();
  });
  test("the null arm, with and without triggerItemId", () => {
    const a = validateIncidentGet("m", { record: null, reason: "no_item" });
    expect(a).toEqual({ record: null, reason: "no_item" });
    expect("triggerItemId" in a).toBe(false);
    const b = validateIncidentGet("m", {
      record: null,
      reason: "not_assembled",
      triggerItemId: "pagerduty:1",
    });
    expect(b).toEqual({ record: null, reason: "not_assembled", triggerItemId: "pagerduty:1" });
  });
  test("rejects malformed arms", () => {
    expect(() => validateIncidentGet("m", {})).toThrow(IpcResponseError);
    expect(() => validateIncidentGet("m", { record: null })).toThrow(IpcResponseError);
    expect(() =>
      validateIncidentGet("m", { record: null, reason: "r", triggerItemId: null }),
    ).toThrow(IpcResponseError);
    missingEach(detail, (r) => validateIncidentGet("m", { record: r }));
    expect(() => validateIncidentGet("m", { record: detail({ cascade: "x" }) })).toThrow(
      IpcResponseError,
    );
    expect(() =>
      validateIncidentGet("m", { record: detail({ versions: [{ version: 1 }] }) }),
    ).toThrow(IpcResponseError);
  });
});

const tl = (over: R = {}): R => ({
  recordId: "r1",
  version: 1,
  currentVersion: 2,
  events: [
    {
      atMs: 1,
      atBasis: "source",
      kind: "opened",
      source: "pagerduty",
      itemId: null,
      text: "t",
      rule: null,
    },
  ],
  notes: ["n"],
  ...over,
});

describe("validateIncidentTimeline", () => {
  test("accepts a reply and keeps unknown enum members", () => {
    const out = validateIncidentTimeline(
      "m",
      tl({ events: [{ ...(tl()["events"] as R[])[0], kind: "novel", atBasis: "x" }] }),
    );
    expect(out.events[0]?.kind).toBe("novel");
    expect(out.notes).toEqual(["n"]);
  });
  test("rejects malformed replies", () => {
    missingEach(tl, (r) => validateIncidentTimeline("m", r));
    for (const k of Object.keys((tl()["events"] as R[])[0] as R)) {
      const e = { ...(tl()["events"] as R[])[0] };
      delete e[k];
      expect(() => validateIncidentTimeline("m", tl({ events: [e] }))).toThrow(IpcResponseError);
    }
    expect(() => validateIncidentTimeline("m", tl({ notes: [1] }))).toThrow(IpcResponseError);
  });
});

const fnd = (over: R = {}): R => ({
  id: "f1",
  kind: "k",
  key: "kk",
  service: null,
  detail: { a: 1 },
  openedAtMs: 1,
  lastSeenAtMs: 2,
  clearedAtMs: null,
  ...over,
});

describe("validateIncidentFindings", () => {
  test("accepts findings, detail passes through as given", () => {
    const out = validateIncidentFindings("m", {
      findings: [fnd(), fnd({ detail: null, clearedAtMs: 5 })],
    });
    expect(out.findings[0]?.detail).toEqual({ a: 1 });
    expect(out.findings[1]?.clearedAtMs).toBe(5);
    expect(validateIncidentFindings("m", { findings: [] })).toEqual({ findings: [] });
  });
  test("rejects malformed", () => {
    expect(() => validateIncidentFindings("m", { findings: 1 })).toThrow(IpcResponseError);
    for (const k of Object.keys(fnd())) {
      if (k === "detail") continue;
      const f = fnd();
      delete f[k];
      expect(() => validateIncidentFindings("m", { findings: [f] })).toThrow(IpcResponseError);
    }
  });
});

describe("validateIncidentProposals", () => {
  test("accepts a reply; reversibleIf and app stay absent unless sent", () => {
    const out = validateIncidentProposals("m", proposals());
    expect("reversibleIf" in (out.proposals[0] ?? {})).toBe(false);
    expect("app" in (out.unavailable[0] ?? {})).toBe(false);
    const full = validateIncidentProposals(
      "m",
      proposals({
        proposals: [prop({ reversibleIf: "x", evidence: null, confidence: null, status: "novel" })],
        unavailable: [{ kind: "rollback_deploy", code: "c", reason: "r", app: "a" }],
      }),
    );
    expect(full.proposals[0]?.reversibleIf).toBe("x");
    expect(full.proposals[0]?.evidence).toBeNull();
    expect(full.unavailable[0]?.app).toBe("a");
    const noConf = validateIncidentProposals(
      "m",
      proposals({ proposals: [prop({ evidence: evidence({ confidence: null }) })] }),
    );
    expect(noConf.proposals[0]?.evidence?.confidence).toBeNull();
  });
  test("rejects malformed", () => {
    missingEach(proposals, (r) => validateIncidentProposals("m", r));
    for (const k of Object.keys(prop())) {
      if (k === "input") continue;
      const p = prop();
      delete p[k];
      expect(() => validateIncidentProposals("m", proposals({ proposals: [p] }))).toThrow(
        IpcResponseError,
      );
    }
    for (const k of Object.keys(evidence())) {
      const e = evidence();
      delete e[k];
      expect(() =>
        validateIncidentProposals("m", proposals({ proposals: [prop({ evidence: e })] })),
      ).toThrow(IpcResponseError);
    }
    const bad = (over: R): void => {
      expect(() => validateIncidentProposals("m", proposals({ proposals: [prop(over)] }))).toThrow(
        IpcResponseError,
      );
    };
    bad({ reversibleIf: null });
    bad({ evidence: evidence({ confidence: { terms: [{ name: "n" }], total: 1 } }) });
    expect(() =>
      validateIncidentProposals("m", proposals({ unavailable: [{ kind: "k", code: "c" }] })),
    ).toThrow(IpcResponseError);
    expect(() =>
      validateIncidentProposals(
        "m",
        proposals({ unavailable: [{ kind: "k", code: "c", reason: "r", app: 1 }] }),
      ),
    ).toThrow(IpcResponseError);
  });
});

describe("client methods", () => {
  test("incidentList sends only the given params", async () => {
    const ipc = new FakeIpc([list(), list()]);
    const c = makeClient(ipc);
    await c.incidentList();
    await c.incidentList({ open: true, source: "sentry", limit: 5 });
    expect(ipc.calls[0]).toEqual({ method: "incident.list", params: {} });
    expect(ipc.calls[1]).toEqual({
      method: "incident.list",
      params: { open: true, source: "sentry", limit: 5 },
    });
  });

  test("incidentGet, incidentTimeline and incidentFindings", async () => {
    const ipc = new FakeIpc([
      { record: null, reason: "no_item" },
      tl(),
      { findings: [] },
      { findings: [] },
    ]);
    const c = makeClient(ipc);
    expect(await c.incidentGet("r1")).toEqual({ record: null, reason: "no_item" });
    await c.incidentTimeline({ id: "r1" });
    await c.incidentFindings();
    await c.incidentFindings({ all: true, limit: 9 });
    expect(ipc.calls[0]).toEqual({ method: "incident.get", params: { id: "r1" } });
    expect(ipc.calls[1]).toEqual({ method: "incident.timeline", params: { id: "r1" } });
    expect(ipc.calls[2]).toEqual({ method: "incident.findings", params: {} });
    expect(ipc.calls[3]).toEqual({ method: "incident.findings", params: { all: true, limit: 9 } });
  });

  test("incidentTimeline sends version when given", async () => {
    const ipc = new FakeIpc([tl()]);
    await makeClient(ipc).incidentTimeline({ id: "r1", version: 2 });
    expect(ipc.calls[0]?.params).toEqual({ id: "r1", version: 2 });
  });

  test("incidentProposals types and sends revive: false, and omits it otherwise", async () => {
    const ipc = new FakeIpc([proposals(), proposals()]);
    const c = makeClient(ipc);
    await c.incidentProposals({ id: "r1" });
    await c.incidentProposals({ id: "r1", revive: false });
    expect(ipc.calls[0]?.params).toEqual({ id: "r1" });
    expect(Object.keys(ipc.calls[0]?.params as R)).toEqual(["id"]);
    expect(ipc.calls[1]?.params).toEqual({ id: "r1", revive: false });
  });

  test("a malformed reply throws IpcResponseError", async () => {
    const c = makeClient(new FakeIpc([{}, {}, {}, {}, {}]));
    await expect(c.incidentList()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.incidentGet("x")).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.incidentTimeline({ id: "x" })).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.incidentFindings()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.incidentProposals({ id: "x" })).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient incident", () => {
  test("fixtures are returned as given", async () => {
    const l = validateIncidentList("t", list());
    const p = validateIncidentProposals("t", proposals());
    const m = new MockClient({ incidentList: l, incidentProposals: p });
    expect(await m.incidentList()).toBe(l);
    expect(await m.incidentProposals({ id: "x" })).toBe(p);
  });
});

describe("incident.proposals without storing (Nimbus#2483)", () => {
  const draft = (over: R = {}): R => ({
    id: "p9",
    kind: "rollback_deploy",
    toolId: "t",
    input: { a: 1 },
    confidence: 0.5,
    evidence: evidence(),
    ...over,
  });

  test("derived is absent unless sent, kept when empty, and validated when present", () => {
    expect("derived" in validateIncidentProposals("m", proposals())).toBe(false);
    expect(validateIncidentProposals("m", proposals({ derived: [] })).derived).toEqual([]);
    const out = validateIncidentProposals(
      "m",
      proposals({ derived: [draft({ extra: 1 }), draft({ evidence: null, confidence: null })] }),
    );
    expect(out.derived?.[0]?.id).toBe("p9");
    expect(out.derived?.[0]?.input).toEqual({ a: 1 });
    expect((out.derived?.[0] as R | undefined)?.["extra"]).toBe(1);
    expect(out.derived?.[1]?.evidence).toBeNull();
    expect(out.derived?.[1]?.confidence).toBeNull();
  });

  test("a malformed derived list or entry throws", () => {
    for (const d of [null, {}, "x"]) {
      expect(() => validateIncidentProposals("m", proposals({ derived: d }))).toThrow(
        IpcResponseError,
      );
    }
    for (const k of ["id", "kind", "toolId", "confidence", "evidence"]) {
      const d = draft();
      delete d[k];
      expect(() => validateIncidentProposals("m", proposals({ derived: [d] })), k).toThrow(
        IpcResponseError,
      );
    }
    expect(() =>
      validateIncidentProposals("m", proposals({ derived: [draft({ confidence: "x" })] })),
    ).toThrow(IpcResponseError);
  });

  test("store is sent only when given", async () => {
    const ipc = new FakeIpc([proposals(), proposals(), proposals()]);
    const c = makeClient(ipc);
    await c.incidentProposals({ id: "r1", store: true });
    await c.incidentProposals({ id: "r1", store: false });
    await c.incidentProposals({ id: "r1", revive: false, store: false });
    expect(ipc.calls.map((x) => x.params)).toEqual([
      { id: "r1", store: true },
      { id: "r1", store: false },
      { id: "r1", revive: false, store: false },
    ]);
  });
});

describe("the open cascade", () => {
  const groupOf = (g: unknown) => validateIncidentList("m", list({ groups: [g] })).groups?.[0];
  const standingOf = (c: unknown) =>
    validateIncidentGet("m", { record: detail({ cascade: c }) }).record?.cascade;

  test("keeps every reason arm, and names it does not know", () => {
    for (const reason of [
      { kind: "shared_deployment", deploymentId: "d" },
      { kind: "time_only", minutesAfterRoot: -3 },
      { kind: "later", x: 1 },
    ]) {
      const g = group({ relation: "later", members: [member({ role: "later", reason })] });
      expect(groupOf(g)).toEqual(g as never);
    }
  });

  test("rejects a missing or mistyped group field", () => {
    missingEach(group, groupOf);
    for (const m of [
      ...["recordId", "role", "reason", "title", "source", "service", "openedAtMs"].map((k) =>
        member({ [k]: [] }),
      ),
      ...["kind", "path", "dependents", "deploymentId", "minutesAfterRoot"].map((k) =>
        member({ reason: { kind: "time_only", [k]: {} } }),
      ),
      member({ reason: { kind: "declared_dependency", path: [1] } }),
    ]) {
      expect(() => groupOf(group({ members: [m] }))).toThrow(IpcResponseError);
    }
  });

  test("a standing: ok needs every field, any other status keeps what it sent", () => {
    expect(standingOf(standing({ future: 1 }))).toEqual(standing({ future: 1 }) as never);
    missingEach(standing, standingOf);
    for (const c of [{ status: "later", x: 1 }, standing({ status: "later" })]) {
      expect(standingOf(c)).toEqual(c as never);
    }
  });

  test("rejects a mistyped standing", () => {
    for (const c of [
      undefined,
      {},
      { status: 1 },
      ...["role", "rootRecordId", "group", "truncated", "markdown"].map((k) => ({
        status: "later",
        [k]: 1,
      })),
    ]) {
      expect(() => standingOf(c)).toThrow(IpcResponseError);
    }
  });
});
