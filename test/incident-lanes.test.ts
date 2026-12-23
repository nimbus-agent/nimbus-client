import { describe, expect, test } from "bun:test";

import { readIncidentRecord } from "../src/index.ts";

type Rec = Record<string, unknown>;

const item = { id: "github:1", service: "github", title: "Fix pay", url: null };
const lanes = (): Rec => ({
  trigger: {
    itemId: "pd:1",
    service: "pagerduty",
    type: "incident",
    title: "Pay down",
    url: "https://x.test",
  },
  change: {
    skipped: null,
    deployment: {
      id: "d1",
      title: "Deploy",
      url: null,
      provider: "github",
      environment: "prod",
      sha: "abc",
      ref: "main",
      startedAtMs: 1,
      finishedAtMs: null,
      conclusion: "success",
      minutesBeforeOpen: 4,
    },
    graphCorrelated: null,
    pr: { ...item, mergedAtMs: null },
    ci: { ...item, conclusion: null, atMs: 2 },
  },
  chat: { skipped: null, total: 5, messages: [{ ...item, atMs: 3 }] },
  prior: {
    skipped: null,
    total: 1,
    incidents: [
      { ...item, type: "incident", openedAtMs: null, status: "closed", closedAtMs: 4, actions: 0 },
    ],
  },
  concurrent: {
    skipped: "no_open_time",
    total: 0,
    records: [
      {
        recordId: "r",
        triggerItemId: "t",
        source: "jira",
        severity: null,
        service: null,
        openedAtMs: 5,
      },
    ],
  },
});

describe("readIncidentRecord", () => {
  test("reads every lane, unchanged, and nothing else of the record", () => {
    expect(readIncidentRecord({ schema: 1, engine: 2, gaps: [], ...lanes() }) as Rec).toEqual(
      lanes(),
    );
  });

  test("reads a record of engine 1, whose earlier incidents have no action count", () => {
    const r = lanes();
    const incidents = (r["prior"] as Rec)["incidents"] as Rec[];
    delete incidents[0]?.["actions"];
    expect(readIncidentRecord({ schema: 1, ...r }).prior?.incidents).toHaveLength(1);
  });

  test("gives nothing for another schema, null or a value that is not an object", () => {
    for (const v of [null, undefined, "x", [], {}, { ...lanes() }, { schema: 2, ...lanes() }]) {
      expect(readIncidentRecord(v)).toEqual({});
    }
  });

  test("leaves out only the lane that does not match, whichever field is wrong", () => {
    const break1 = (o: Rec, at: string[], out: [string, Rec][]) => {
      for (const [k, v] of Object.entries(o)) {
        const copy = structuredClone(lanes());
        let cur = copy;
        for (const p of at) cur = cur[p] as Rec;
        cur[k] = { bad: true };
        out.push([[...at, k].join("."), copy]);
        if (typeof v === "object" && v !== null) break1(v as Rec, [...at, k], out);
      }
      return out;
    };
    const cases = break1(lanes(), [], []);
    expect(cases.length).toBeGreaterThan(40);
    for (const [path, rec] of cases) {
      const got = Object.keys(readIncidentRecord({ schema: 1, ...rec }));
      const lane = path.split(".")[0] as string;
      expect(got, path).toEqual(Object.keys(lanes()).filter((k) => k !== lane));
    }
  });
});
