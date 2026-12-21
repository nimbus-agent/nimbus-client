import { describe, expect, test } from "bun:test";

import { validateIncidentAdvisory, validateIncidentDebt } from "../src/incident.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError, validateWorkflowScheduleList } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shapes `automation/workflow-schedule-view.ts`,
// `ipc/incident-rpc.ts` and `debt/debt-types.ts` return (Gateway 12.7.4).
type R = Record<string, unknown>;

const schedule = (over: R = {}): R => ({
  name: "weekly",
  schedule: "0 8 * * 1",
  timezone: "Europe/Berlin",
  nextFireAt: 10,
  lastFireAt: null,
  lastRunStatus: null,
  blockedRunId: null,
  blockedStepLabel: null,
  ...over,
});

const symbol = (over: R = {}): R => ({
  name: "charge",
  file: "src/pay.ts",
  root: "/repo",
  incidentCount: 2,
  lastTouchMs: null,
  incidents: [{ id: "inc_1", title: "t", openedAtMs: 1 }],
  ...over,
});

const debt = (over: R = {}): R => ({
  status: "ok",
  windowDays: 365,
  untouchedDays: 180,
  minIncidents: 2,
  symbols: [symbol()],
  omitted: 0,
  gaps: [{ category: "no_incidents", detail: "d" }],
  counts: { incidentsScanned: 3, rootsScanned: 1, filesJudged: 4 },
  ...over,
});

describe("validateWorkflowScheduleList", () => {
  test("accepts a reply, nulls kept, unknown keys pass through", () => {
    const out = validateWorkflowScheduleList("t", {
      schedules: [schedule({ blockedRunId: "run_1", blockedStepLabel: "post", extra: 1 })],
    });
    expect(out.schedules[0]?.blockedRunId).toBe("run_1");
    expect(out.schedules[0]?.lastFireAt).toBeNull();
    expect((out.schedules[0] as R)["extra"]).toBe(1);
  });

  test("rejects malformed replies", () => {
    expect(() => validateWorkflowScheduleList("t", {})).toThrow(IpcResponseError);
    expect(() => validateWorkflowScheduleList("t", { schedules: [schedule({ name: 1 })] })).toThrow(
      IpcResponseError,
    );
    expect(() =>
      validateWorkflowScheduleList("t", { schedules: [schedule({ nextFireAt: "soon" })] }),
    ).toThrow(IpcResponseError);
  });
});

describe("validateIncidentAdvisory", () => {
  test("a boolean, nothing else", () => {
    expect(validateIncidentAdvisory("t", { advisory: true }).advisory).toBe(true);
    expect(() => validateIncidentAdvisory("t", {})).toThrow(IpcResponseError);
    expect(() => validateIncidentAdvisory("t", { advisory: "yes" })).toThrow(IpcResponseError);
  });
});

describe("validateIncidentDebt", () => {
  test("accepts a reply; an unknown status is kept; remediation stays absent unless sent", () => {
    const out = validateIncidentDebt("t", debt({ status: "later" }));
    expect(out.status).toBe("later");
    expect(out.symbols[0]?.incidents[0]?.title).toBe("t");
    expect(out.gaps[0]).toEqual({ category: "no_incidents", detail: "d" });
    const withFix = validateIncidentDebt(
      "t",
      debt({ gaps: [{ category: "no_roots", detail: "d", remediation: "r" }] }),
    );
    expect(withFix.gaps[0]?.remediation).toBe("r");
  });

  test("rejects malformed replies", () => {
    expect(() => validateIncidentDebt("t", {})).toThrow(IpcResponseError);
    expect(() =>
      validateIncidentDebt("t", debt({ symbols: [symbol({ incidentCount: "2" })] })),
    ).toThrow(IpcResponseError);
    expect(() => validateIncidentDebt("t", debt({ counts: {} }))).toThrow(IpcResponseError);
    expect(() =>
      validateIncidentDebt("t", debt({ gaps: [{ category: "c", detail: "d", remediation: 1 }] })),
    ).toThrow(IpcResponseError);
  });
});

describe("client methods", () => {
  test("workflowScheduleList and incidentAdvisory send empty params", async () => {
    const ipc = new FakeIpc([{ schedules: [] }, { advisory: false }]);
    const c = makeClient(ipc);
    expect(await c.workflowScheduleList()).toEqual({ schedules: [] });
    expect(await c.incidentAdvisory()).toEqual({ advisory: false });
    expect(ipc.calls[0]).toEqual({ method: "workflow.scheduleList", params: {} });
    expect(ipc.calls[1]).toEqual({ method: "incident.advisory", params: {} });
  });

  test("incidentDebt sends only the given params", async () => {
    const ipc = new FakeIpc([debt(), debt()]);
    const c = makeClient(ipc);
    await c.incidentDebt();
    await c.incidentDebt({ since: 90, minIncidents: 3 });
    expect(ipc.calls[0]).toEqual({ method: "incident.debt", params: {} });
    expect(ipc.calls[1]).toEqual({
      method: "incident.debt",
      params: { since: 90, minIncidents: 3 },
    });
  });

  test("a malformed reply throws IpcResponseError", async () => {
    const c = makeClient(new FakeIpc([{}, {}, {}]));
    await expect(c.workflowScheduleList()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.incidentAdvisory()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.incidentDebt()).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient", () => {
  test("defaults: no schedules, advisory off, no debt", async () => {
    const m = new MockClient();
    expect(await m.workflowScheduleList()).toEqual({ schedules: [] });
    expect(await m.incidentAdvisory()).toEqual({ advisory: false });
    expect((await m.incidentDebt()).status).toBe("no_incidents");
  });

  test("fixtures are returned as given", async () => {
    const d = validateIncidentDebt("t", debt());
    const s = validateWorkflowScheduleList("t", { schedules: [schedule()] });
    const m = new MockClient({
      incidentDebt: d,
      workflowScheduleList: s,
      incidentAdvisory: { advisory: true },
    });
    expect(await m.incidentDebt({ since: 1 })).toBe(d);
    expect(await m.workflowScheduleList()).toBe(s);
    expect(await m.incidentAdvisory()).toEqual({ advisory: true });
  });
});

describe("incidentDebt timeout", () => {
  test("timeoutMs is passed to the call only when given", async () => {
    const ipc = new FakeIpc([debt(), debt()]);
    const c = makeClient(ipc);
    await c.incidentDebt({}, { timeoutMs: 120_000 });
    await c.incidentDebt();
    expect(ipc.calls[0]).toEqual({
      method: "incident.debt",
      params: {},
      opts: { timeoutMs: 120_000 },
    });
    expect(ipc.calls[1]).toEqual({ method: "incident.debt", params: {} });
  });
});

describe("workflowList schedule fields", () => {
  const row = (over: R = {}): R => ({
    id: "w",
    name: "n",
    description: null,
    steps_json: "[]",
    created_at: 1,
    updated_at: 2,
    ...over,
  });

  test("kept when sent (string or null), absent when not", async () => {
    const ipc = new FakeIpc([
      {
        workflows: [
          row({ schedule: "0 8 * * 1", schedule_tz: "Europe/Berlin" }),
          row({ schedule: null, schedule_tz: null }),
          row(),
        ],
      },
    ]);
    const { workflows } = await makeClient(ipc).workflowList();
    expect(workflows[0]?.schedule).toBe("0 8 * * 1");
    expect(workflows[0]?.schedule_tz).toBe("Europe/Berlin");
    expect(workflows[1]?.schedule).toBeNull();
    expect("schedule" in (workflows[2] ?? {})).toBe(false);
  });

  test("a mistyped schedule is refused", async () => {
    const c = makeClient(new FakeIpc([{ workflows: [row({ schedule: 5 })] }]));
    await expect(c.workflowList()).rejects.toBeInstanceOf(IpcResponseError);
  });
});
