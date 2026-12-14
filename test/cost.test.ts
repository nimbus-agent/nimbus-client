import { describe, expect, test } from "bun:test";

import { type CostWhyReport, costWhyWireParams, validateCostWhy } from "../src/cost.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type R = Record<string, unknown>;

// Synthetic replies in the shapes `cost-why-rpc.ts` returns (`CostWhyEmpty`, `CostWhyResult`).
const win = (over: R = {}): R => ({
  fromDay: "2026-01-15",
  toDay: "2026-01-28",
  label: "last 14 days",
  ...over,
});

const mover = (over: R = {}): R => ({
  service: "api",
  part: "Amazon EC2",
  provider: "aws",
  current: 10,
  previous: 4,
  change: 6,
  ...over,
});

const cur = (over: R = {}): R => ({
  current: 10,
  previous: 4,
  change: 6,
  changePct: 150,
  spikeDay: "2026-01-20",
  movers: [mover()],
  moversTruncated: 0,
  ...over,
});

const prRow = (over: R = {}): R => ({
  repo: "acme/api",
  number: 12,
  title: "Bigger instances",
  url: "https://example.com/pr/12",
  author: "dana",
  ...over,
});

const deploy = (over: R = {}): R => ({
  sha: "abc",
  environment: "prod",
  startedAtMs: 1,
  finishedAtMs: 2,
  conclusion: "success",
  url: null,
  runId: null,
  nearSpike: true,
  pr: prRow(),
  ...over,
});

const flag = (over: R = {}): R => ({
  service: "launchdarkly",
  key: "big-cache",
  name: "Big cache",
  changedAtMs: 3,
  environments: ["prod"],
  ...over,
});

const ctx = (over: R = {}): R => ({
  serviceId: "api",
  configured: true,
  deploys: [deploy()],
  deploysTruncated: 0,
  flags: [flag()],
  flagsTruncated: 0,
  owners: [{ label: "team-a", share: 1, resolved: true }],
  gaps: [],
  ...over,
});

const fresh = (over: R = {}): R => ({
  source: "aws_cur",
  lastDay: "2026-01-28",
  provisionalFrom: "2026-01-26",
  ...over,
});

const report = (over: R = {}): R => ({
  target: { kind: "service", name: "api" },
  range: win(),
  previous: win({ fromDay: "2026-01-01", toDay: "2026-01-14", label: "the 14 days before" }),
  byCurrency: { USD: cur() },
  services: ["api"],
  provisionalFrom: null,
  coverage: { USD: { current: 14, previous: 14, days: 14 } },
  unassigned: { USD: { current: 0, previous: 0 } },
  empty: false,
  freshness: [fresh()],
  excludedSources: [{ source: "vantage", provider: "aws", reason: "authoritative" }],
  notes: ["a note"],
  context: [ctx()],
  attribution: ["dbt model x"],
  ...over,
});

const emptyArm = (over: R = {}): R => ({
  empty: true,
  range: win(),
  previous: win(),
  context: [],
  ...over,
});

const missing = (o: R, k: string): R => {
  const { [k]: _gone, ...rest } = o;
  return rest;
};

const rejects = (v: unknown): void => {
  expect(() => validateCostWhy("cost.why", v)).toThrow(IpcResponseError);
};

describe("validateCostWhy — empty arm", () => {
  test("accepts the empty arm and keeps unknown keys", () => {
    const out = validateCostWhy("cost.why", emptyArm({ future: 1 }));
    expect(out.empty).toBe(true);
    expect(out.context).toEqual([]);
    expect((out as R)["future"]).toBe(1);
  });

  test("rejects a missing or mistyped field, and a missing or non-boolean empty", () => {
    for (const k of Object.keys(emptyArm())) rejects(missing(emptyArm(), k));
    rejects(emptyArm({ range: null }));
    rejects(emptyArm({ previous: win({ label: 1 }) }));
    rejects(emptyArm({ context: {} }));
    rejects(emptyArm({ empty: "true" }));
    for (const bad of [null, [], 1]) rejects(bad);
  });
});

describe("validateCostWhy — report arm", () => {
  test("accepts the full comparison, keeps unknown keys at each level, and an unknown enum", () => {
    const out = validateCostWhy(
      "cost.why",
      report({
        x: 1,
        target: { kind: "bundle", name: "api", y: 2 },
        byCurrency: { USD: cur({ z: 3, movers: [mover({ w: 4, service: null })] }) },
        context: [ctx({ flags: [flag({ service: "newflags" })], deploys: [deploy({ pr: null })] })],
      }),
    ) as CostWhyReport;
    expect(out.empty).toBe(false);
    expect((out as R)["x"]).toBe(1);
    expect(out.target.kind).toBe("bundle");
    expect((out.target as R)["y"]).toBe(2);
    expect((out.byCurrency["USD"] as R)["z"]).toBe(3);
    expect(out.byCurrency["USD"]?.movers[0]?.service).toBeNull();
    expect(out.context[0]?.flags[0]?.service).toBe("newflags");
    expect(out.context[0]?.deploys[0]?.pr).toBeNull();
    expect(out.coverage["USD"]?.days).toBe(14);
  });

  test("freshness: optional parts absent stay absent, present ones are validated", () => {
    const plain = validateCostWhy("cost.why", report()) as CostWhyReport;
    expect("gap" in (plain.freshness[0] as R)).toBe(false);
    expect("unpriced" in (plain.freshness[0] as R)).toBe(false);
    const full = validateCostWhy(
      "cost.why",
      report({
        freshness: [
          fresh({
            gap: "no billing access",
            rateHint: "[cost.gitlab] rate_per_minute",
            unpriced: [{ unit: "minute", quantity: 30, lines: 2 }],
          }),
        ],
      }),
    ) as CostWhyReport;
    expect(full.freshness[0]?.gap).toBe("no billing access");
    expect(full.freshness[0]?.rateHint).toBe("[cost.gitlab] rate_per_minute");
    expect(full.freshness[0]?.unpriced).toEqual([{ unit: "minute", quantity: 30, lines: 2 }]);
    rejects(report({ freshness: [fresh({ gap: 1 })] }));
    rejects(report({ freshness: [fresh({ rateHint: null })] }));
    rejects(report({ freshness: [fresh({ unpriced: {} })] }));
    rejects(report({ freshness: [fresh({ unpriced: [{ unit: "m", quantity: "1", lines: 1 }] })] }));
  });

  test("rejects each missing top-level field", () => {
    for (const k of Object.keys(report())) rejects(missing(report(), k));
  });

  test("rejects mistyped top-level fields", () => {
    for (const [k, v] of [
      ["target", { kind: 1, name: "a" }],
      ["target", { kind: "service" }],
      ["range", { fromDay: "a", toDay: "b" }],
      ["byCurrency", []],
      ["byCurrency", { USD: null }],
      ["services", [1]],
      ["provisionalFrom", 1],
      ["coverage", { USD: { current: 1, previous: 1 } }],
      ["unassigned", { USD: { current: "1", previous: 1 } }],
      ["freshness", [fresh({ lastDay: 1 })]],
      ["freshness", [fresh({ provisionalFrom: 1 })]],
      ["freshness", [missing(fresh(), "source")]],
      ["excludedSources", [{ source: "a", provider: "b" }]],
      ["notes", "n"],
      ["attribution", [null]],
    ] as const) {
      rejects(report({ [k]: v }));
    }
  });

  test("rejects each missing and each mistyped currency and mover field", () => {
    for (const k of Object.keys(cur())) rejects(report({ byCurrency: { USD: missing(cur(), k) } }));
    for (const [k, v] of [
      ["current", "1"],
      ["previous", "1"],
      ["change", "1"],
      ["changePct", "1"],
      ["spikeDay", 1],
      ["movers", {}],
      ["moversTruncated", null],
    ] as const) {
      rejects(report({ byCurrency: { USD: cur({ [k]: v }) } }));
    }
    for (const k of Object.keys(mover())) {
      rejects(report({ byCurrency: { USD: cur({ movers: [missing(mover(), k)] }) } }));
    }
    for (const [k, v] of [
      ["service", 1],
      ["part", 1],
      ["provider", null],
      ["current", "1"],
      ["previous", "1"],
      ["change", "1"],
    ] as const) {
      rejects(report({ byCurrency: { USD: cur({ movers: [mover({ [k]: v })] }) } }));
    }
  });

  test("rejects each missing and each mistyped context, deploy, pr, flag and owner field", () => {
    for (const k of Object.keys(ctx())) rejects(report({ context: [missing(ctx(), k)] }));
    for (const [k, v] of [
      ["serviceId", 1],
      ["configured", "y"],
      ["deploys", {}],
      ["deploysTruncated", "0"],
      ["flags", null],
      ["flagsTruncated", "0"],
      ["owners", {}],
      ["owners", [{ label: "a", share: "1", resolved: true }]],
      ["owners", [{ label: "a", share: 1 }]],
      ["owners", [{ share: 1, resolved: true }]],
      ["gaps", [1]],
    ] as const) {
      rejects(report({ context: [ctx({ [k]: v })] }));
    }
    for (const k of Object.keys(deploy())) {
      rejects(report({ context: [ctx({ deploys: [missing(deploy(), k)] })] }));
    }
    for (const [k, v] of [
      ["sha", 1],
      ["environment", 1],
      ["startedAtMs", "1"],
      ["finishedAtMs", "2"],
      ["conclusion", null],
      ["url", 1],
      ["runId", 1],
      ["nearSpike", "y"],
      ["pr", "x"],
    ] as const) {
      rejects(report({ context: [ctx({ deploys: [deploy({ [k]: v })] })] }));
    }
    for (const k of Object.keys(prRow())) {
      rejects(report({ context: [ctx({ deploys: [deploy({ pr: missing(prRow(), k) })] })] }));
    }
    for (const [k, v] of [
      ["repo", 1],
      ["number", "12"],
      ["title", null],
      ["url", 1],
      ["author", 1],
    ] as const) {
      rejects(report({ context: [ctx({ deploys: [deploy({ pr: prRow({ [k]: v }) })] })] }));
    }
    for (const k of Object.keys(flag())) {
      rejects(report({ context: [ctx({ flags: [missing(flag(), k)] })] }));
    }
    for (const [k, v] of [
      ["service", 1],
      ["key", 1],
      ["name", null],
      ["changedAtMs", "3"],
      ["environments", [1]],
    ] as const) {
      rejects(report({ context: [ctx({ flags: [flag({ [k]: v })] })] }));
    }
  });
});

describe("NimbusClient costWhy", () => {
  test("omits an absent period, sends a given one, and validates either arm", async () => {
    const ipc = new FakeIpc([emptyArm(), report()]);
    const c = makeClient(ipc);
    expect((await c.costWhy({ target: "api" })).empty).toBe(true);
    expect((await c.costWhy({ target: "api", period: "week" })).empty).toBe(false);
    expect(ipc.calls).toEqual([
      { method: "cost.why", params: { target: "api" } },
      { method: "cost.why", params: { target: "api", period: "week" } },
    ]);
    expect(costWhyWireParams({ target: "t", period: "30d" })).toEqual({
      target: "t",
      period: "30d",
    });
  });

  test("a malformed reply rejects", async () => {
    const ipc = new FakeIpc([{ empty: false }]);
    await expect(makeClient(ipc).costWhy({ target: "x" })).rejects.toThrow(IpcResponseError);
  });

  test("MockClient serves a fixture", async () => {
    const fixture = validateCostWhy("cost.why", report());
    const m = new MockClient({ costWhy: fixture });
    expect(await m.costWhy({ target: "api" })).toBe(fixture);
  });
});
