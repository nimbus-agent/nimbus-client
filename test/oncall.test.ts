import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { validateOncallHandoff, validateOncallNow } from "../src/oncall.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `oncall-now-rpc.ts` / `oncall-handoff-rpc.ts` return.
type R = Record<string, unknown>;

const shift = (over: R = {}): R => ({
  source: "pagerduty",
  userName: "Ada",
  userEmail: null,
  policyName: "P1",
  scheduleName: null,
  level: 1,
  startMs: 1,
  endMs: null,
  isMe: false,
  serviceNames: ["pay"],
  serviceIds: ["svc1"],
  ...over,
});

const now = (over: R = {}): R => ({
  status: "ok",
  asOfMs: 10,
  query: null,
  resolvedVia: null,
  youAreOnCall: false,
  sources: [{ source: "pagerduty", oldestFetchedMs: 5, stale: false }],
  shifts: [shift()],
  next: [],
  known: [],
  gaps: [],
  ...over,
});

const cnt = (items: unknown[] = []): R => ({ items, total: items.length });
const dep = (): R => ({
  id: "d1",
  title: "deploy",
  url: null,
  serviceId: "pay",
  environment: "prod",
  provider: "github",
  conclusion: "success",
  startedAtMs: 3,
  sha: "abc",
});
const ref = (over: R = {}): R => ({
  recordId: "r1",
  triggerItemId: "pagerduty:1",
  triggerService: "pagerduty",
  service: null,
  title: "t",
  severity: null,
  status: "open",
  openedAtMs: 1,
  closedAtMs: null,
  ...over,
});
const records = (): R => ({
  status: "ok",
  opened: cnt([ref()]),
  resolved: cnt(),
  stillOpen: cnt([ref()]),
  smouldering: cnt([ref({ reason: "open_over_4h" })]),
  freshness: [{ service: "pagerduty", connected: true, lastSyncMs: null }],
  gaps: [{ code: "c", detail: "d" }],
});
const handoff = (over: R = {}): R => ({
  status: "ok",
  asOfMs: 10,
  window: { fromMs: 1, toMs: 9, basis: "default", reason: "last 12h" },
  service: null,
  known: [],
  shift: {
    status: "ok",
    mine: [],
    onCallNow: [
      {
        source: "jsm",
        userName: "Bo",
        scheduleName: "s",
        policyName: null,
        level: null,
        startMs: null,
        endMs: null,
        isMe: true,
      },
    ],
    next: [],
    sources: [{ source: "jsm", oldestFetchedMs: null, stale: true }],
  },
  events: cnt([
    {
      kind: "opened",
      source: "pagerduty",
      itemId: "i",
      title: "t",
      url: null,
      atMs: 2,
      atBasis: "provider",
      key: null,
      from: null,
      to: null,
    },
  ]),
  deployments: cnt([dep()]),
  stillOpen: cnt([
    {
      source: "pagerduty",
      itemId: "i",
      title: "t",
      url: null,
      status: "triggered",
      severity: null,
      openedAtMs: 1,
      acknowledged: null,
    },
  ]),
  watch: {
    flagged: cnt([
      { reason: "reopened", source: "jsm", itemId: "i", title: "t", url: null, detail: "d" },
    ]),
    deploysWithIncidents: cnt([
      {
        deployment: dep(),
        items: [{ source: "jsm", itemId: "i", title: "t", openedAtMs: 4, stillOpen: true }],
      },
    ]),
    due: cnt([{ service: "jira", itemId: "i", title: "t", url: null, dueMs: 9, overdue: false }]),
  },
  freshness: [{ source: "pagerduty", lastSyncMs: 7 }],
  historyStartsMs: null,
  gaps: [{ code: "x", detail: "y" }],
  ...over,
});

describe("validateOncallNow", () => {
  test("accepts a reply, keeps unknown keys and unknown enum members", () => {
    const out = validateOncallNow(
      "oncall.now",
      now({ extra: 1, status: "novel", shifts: [shift({ f: 2 })] }),
    );
    expect(out.status).toBe("novel");
    expect((out as unknown as R)["extra"]).toBe(1);
    expect((out.shifts[0] as unknown as R)["f"]).toBe(2);
    expect(out.shifts[0]?.userEmail).toBeNull();
  });

  test("rejects a malformed envelope and each missing or mistyped field", () => {
    expect(() => validateOncallNow("m", undefined)).toThrow(IpcResponseError);
    for (const k of Object.keys(now())) {
      const r = now();
      delete r[k];
      expect(() => validateOncallNow("m", r)).toThrow(IpcResponseError);
    }
    for (const k of Object.keys(shift())) {
      const s = shift();
      delete s[k];
      expect(() => validateOncallNow("m", now({ shifts: [s] }))).toThrow(IpcResponseError);
    }
    expect(() => validateOncallNow("m", now({ shifts: [shift({ isMe: "no" })] }))).toThrow(
      IpcResponseError,
    );
    expect(() =>
      validateOncallNow(
        "m",
        now({ sources: [{ source: "pd", oldestFetchedMs: "1", stale: true }] }),
      ),
    ).toThrow(IpcResponseError);
    expect(() => validateOncallNow("m", now({ known: [1] }))).toThrow(IpcResponseError);
  });
});

describe("validateOncallHandoff", () => {
  test("accepts a brief with every section, and records stays absent when the reply has none", () => {
    const out = validateOncallHandoff("oncall.handoff", handoff({ extra: 1 }));
    expect(out.events.items[0]?.atBasis).toBe("provider");
    expect(out.watch.due.items[0]?.dueMs).toBe(9);
    expect("records" in out).toBe(false);
    expect((out as unknown as R)["extra"]).toBe(1);
  });

  test("validates records when present, with the smouldering reason", () => {
    const out = validateOncallHandoff("m", handoff({ records: records() }));
    expect(out.records?.smouldering.items[0]?.reason).toBe("open_over_4h");
    expect(out.records?.freshness[0]?.connected).toBe(true);
  });

  test("a present but mistyped records throws, null included", () => {
    expect(() => validateOncallHandoff("m", handoff({ records: null }))).toThrow(IpcResponseError);
    expect(() =>
      validateOncallHandoff("m", handoff({ records: { ...records(), opened: 1 } })),
    ).toThrow(IpcResponseError);
    expect(() =>
      validateOncallHandoff("m", handoff({ records: { ...records(), smouldering: cnt([ref()]) } })),
    ).toThrow(IpcResponseError);
  });

  test("rejects each missing top-level field and mistyped nested fields", () => {
    for (const k of Object.keys(handoff())) {
      const r = handoff();
      delete r[k];
      expect(() => validateOncallHandoff("m", r)).toThrow(IpcResponseError);
    }
    const bad = (over: R): void => {
      expect(() => validateOncallHandoff("m", handoff(over))).toThrow(IpcResponseError);
    };
    bad({ events: cnt([{ kind: "opened" }]) });
    bad({ deployments: cnt([{ ...dep(), sha: 1 }]) });
    bad({ stillOpen: cnt([{ source: "x" }]) });
    bad({ window: { fromMs: "1", toMs: 9, basis: "d", reason: "r" } });
    bad({
      watch: {
        flagged: cnt(),
        deploysWithIncidents: cnt([{ deployment: dep(), items: [1] }]),
        due: cnt(),
      },
    });
    bad({ freshness: [{ source: "a" }] });
    bad({ gaps: [{ code: 1, detail: "d" }] });
    bad({ shift: { status: "ok", mine: [1], onCallNow: [], next: [], sources: [] } });
    bad({ historyStartsMs: "1" });
  });
});

describe("oncallNow / oncallHandoff", () => {
  test("oncallNow sends no params when none are given, and omits absent keys", async () => {
    const ipc = new FakeIpc([now(), now()]);
    const c = makeClient(ipc);
    await c.oncallNow();
    await c.oncallNow({ service: "pay" });
    expect(ipc.calls[0]).toEqual({ method: "oncall.now", params: {} });
    expect(ipc.calls[1]).toEqual({ method: "oncall.now", params: { service: "pay" } });
  });

  test("oncallHandoff sends only the given params", async () => {
    const ipc = new FakeIpc([handoff(), handoff()]);
    const c = makeClient(ipc);
    await c.oncallHandoff();
    const out = await c.oncallHandoff({ since: "2d", service: "pay" });
    expect(ipc.calls[0]).toEqual({ method: "oncall.handoff", params: {} });
    expect(ipc.calls[1]).toEqual({
      method: "oncall.handoff",
      params: { since: "2d", service: "pay" },
    });
    expect(Object.keys(ipc.calls[1]?.params as R)).not.toContain("until");
    expect(out.status).toBe("ok");
  });

  test("a malformed reply throws IpcResponseError", async () => {
    const c = makeClient(new FakeIpc([{ status: 1 }, { status: 1 }]));
    await expect(c.oncallNow()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.oncallHandoff()).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient oncall", () => {
  test("fixtures are returned as given", async () => {
    const n = validateOncallNow("t", now());
    const h = validateOncallHandoff("t", handoff());
    const m = new MockClient({ oncallNow: n, oncallHandoff: h });
    expect(await m.oncallNow()).toBe(n);
    expect(await m.oncallHandoff()).toBe(h);
  });
});
