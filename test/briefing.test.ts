import { describe, expect, test } from "bun:test";

import {
  validateBriefingGet,
  validateBriefingLatest,
  validateBriefingList,
  validateBriefingStatus,
} from "../src/briefing.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `briefing-rpc.ts` returns.
type R = Record<string, unknown>;

const counts = (over: R = {}): R => ({
  meetings: 1,
  onCallShifts: 0,
  incidents: 2,
  reviews: 3,
  ticketsDue: 4,
  unreadMail: 5,
  unreadChat: 6,
  staleFlags: 7,
  ...over,
});

const summary = (over: R = {}): R => ({
  id: "b1",
  firedAt: 100,
  firedBy: "schedule",
  status: "ok",
  headline: "Busy day",
  counts: counts(),
  toastOutcome: "delivered",
  slotAt: 90,
  errorMsg: null,
  ...over,
});

const run = (over: R = {}): R => ({ ...summary(), markdown: "# Today", ...over });

const status = (over: R = {}): R => ({
  enabled: true,
  schedule: "0 8 * * 1-5",
  tz: "UTC",
  sections: ["calendar", "oncall"],
  retentionDays: 30,
  nextFireMs: 200,
  lastRun: summary(),
  deadlines: {
    enabled: true,
    leadHours: 24,
    quietHours: 8,
    lastScanMs: null,
    lastCandidateCount: null,
    lastNoticeCount: null,
  },
  sources: [{ section: "calendar", services: [{ id: "google", connected: true, lastSyncMs: 50 }] }],
  toastDelivers: true,
  demo: false,
  ...over,
});

describe("validateBriefingLatest / Get", () => {
  test("accepts a run with markdown and passes unknown keys through", () => {
    const out = validateBriefingLatest("briefing.latest", { run: run({ future: 1 }), extra: 2 });
    expect(out.run?.markdown).toBe("# Today");
    expect(out.run?.counts?.staleFlags).toBe(7);
    expect((out.run as unknown as R)["future"]).toBe(1);
    expect((out as unknown as R)["extra"]).toBe(2);
    expect(
      validateBriefingGet("briefing.get", { run: run({ markdown: null }) }).run.markdown,
    ).toBeNull();
  });

  test("a null run is the none-yet arm for latest only", () => {
    expect(validateBriefingLatest("briefing.latest", { run: null }).run).toBeNull();
    expect(() => validateBriefingGet("briefing.get", { run: null })).toThrow(IpcResponseError);
  });

  test("a run with null counts, toast and error is valid", () => {
    const out = validateBriefingGet("briefing.get", {
      run: run({ counts: null, toastOutcome: null, errorMsg: "boom", status: "failed" }),
    });
    expect(out.run.counts).toBeNull();
    expect(out.run.errorMsg).toBe("boom");
  });

  test("an unknown status or firedBy is kept as its string", () => {
    const out = validateBriefingGet("briefing.get", {
      run: run({ status: "weird", firedBy: "x" }),
    });
    expect(out.run.status).toBe("weird");
    expect(out.run.firedBy).toBe("x");
  });

  test("rejects each mistyped or missing field", () => {
    for (const [k, v] of [
      ["id", 1],
      ["firedAt", "1"],
      ["firedBy", 1],
      ["status", 1],
      ["headline", 1],
      ["counts", 3],
      ["toastOutcome", 1],
      ["slotAt", "x"],
      ["errorMsg", 1],
      ["markdown", 1],
    ] as const) {
      expect(() => validateBriefingGet("briefing.get", { run: run({ [k]: v }) })).toThrow(
        IpcResponseError,
      );
    }
    for (const k of ["id", "firedAt", "headline", "counts", "slotAt", "markdown"]) {
      const { [k]: _gone, ...rest } = run();
      expect(() => validateBriefingGet("briefing.get", { run: rest })).toThrow(IpcResponseError);
    }
    for (const k of Object.keys(counts())) {
      expect(() =>
        validateBriefingGet("briefing.get", { run: run({ counts: counts({ [k]: "1" }) }) }),
      ).toThrow(IpcResponseError);
    }
    expect(() => validateBriefingLatest("briefing.latest", 1)).toThrow(IpcResponseError);
  });
});

describe("validateBriefingList", () => {
  test("accepts summaries and rejects a bad row", () => {
    const out = validateBriefingList("briefing.list", { runs: [summary(), summary({ id: "b2" })] });
    expect(out.runs.map((r) => r.id)).toEqual(["b1", "b2"]);
    expect(validateBriefingList("briefing.list", { runs: [] }).runs).toEqual([]);
    expect(() => validateBriefingList("briefing.list", { runs: [summary({ id: 1 })] })).toThrow(
      IpcResponseError,
    );
    expect(() => validateBriefingList("briefing.list", { runs: "x" })).toThrow(IpcResponseError);
    expect(() => validateBriefingList("briefing.list", {})).toThrow(IpcResponseError);
  });
});

describe("validateBriefingStatus", () => {
  test("accepts a status, with and without a last run, and passes unknown keys through", () => {
    const out = validateBriefingStatus("briefing.status", status({ future: 1 }));
    expect(out.lastRun?.id).toBe("b1");
    expect(out.sources[0]?.services[0]?.connected).toBe(true);
    expect((out as unknown as R)["future"]).toBe(1);
    expect(validateBriefingStatus("briefing.status", status({ lastRun: null })).lastRun).toBeNull();
    expect(
      validateBriefingStatus("briefing.status", status({ nextFireMs: null })).nextFireMs,
    ).toBeNull();
  });

  test("rejects each mistyped top-level, nested deadline and source field", () => {
    for (const [k, v] of [
      ["enabled", 1],
      ["schedule", 1],
      ["tz", 1],
      ["sections", [1]],
      ["retentionDays", "1"],
      ["nextFireMs", "x"],
      ["lastRun", 3],
      ["deadlines", null],
      ["sources", {}],
      ["toastDelivers", 1],
      ["demo", 1],
    ] as const) {
      expect(() => validateBriefingStatus("briefing.status", status({ [k]: v }))).toThrow(
        IpcResponseError,
      );
    }
    const d = status()["deadlines"] as R;
    for (const [k, v] of [
      ["enabled", 1],
      ["leadHours", "1"],
      ["quietHours", "1"],
      ["lastScanMs", "x"],
      ["lastCandidateCount", "x"],
      ["lastNoticeCount", "x"],
    ] as const) {
      expect(() =>
        validateBriefingStatus("briefing.status", status({ deadlines: { ...d, [k]: v } })),
      ).toThrow(IpcResponseError);
    }
    expect(() =>
      validateBriefingStatus(
        "briefing.status",
        status({ sources: [{ section: 1, services: [] }] }),
      ),
    ).toThrow(IpcResponseError);
    expect(() =>
      validateBriefingStatus(
        "briefing.status",
        status({
          sources: [{ section: "mail", services: [{ id: "g", connected: 1, lastSyncMs: null }] }],
        }),
      ),
    ).toThrow(IpcResponseError);
  });
});

describe("NimbusClient briefing methods", () => {
  test("latest and status send an empty object", async () => {
    const ipc = new FakeIpc([{ run: null }, status()]);
    const c = makeClient(ipc);
    expect((await c.briefingLatest()).run).toBeNull();
    expect((await c.briefingStatus()).enabled).toBe(true);
    expect(ipc.calls).toEqual([
      { method: "briefing.latest", params: {} },
      { method: "briefing.status", params: {} },
    ]);
  });

  test("list omits an absent limit and forwards a given one", async () => {
    const ipc = new FakeIpc([{ runs: [] }, { runs: [] }]);
    const c = makeClient(ipc);
    await c.briefingList();
    await c.briefingList({ limit: 5 });
    expect(ipc.calls.map((x) => x.params)).toEqual([{}, { limit: 5 }]);
    expect(Object.keys(ipc.calls[0]?.params as R)).toEqual([]);
  });

  test("get sends the id", async () => {
    const ipc = new FakeIpc([{ run: run() }]);
    expect((await makeClient(ipc).briefingGet("b1")).run.id).toBe("b1");
    expect(ipc.calls).toEqual([{ method: "briefing.get", params: { id: "b1" } }]);
  });

  test("MockClient serves its fixtures", async () => {
    const latest = validateBriefingLatest("briefing.latest", { run: run() });
    const m = new MockClient({ briefingLatest: latest });
    expect(await m.briefingLatest()).toEqual(latest);
  });
});
