import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { TOUR_ROOT_NOT_CONFIGURED, validateTourPlan } from "../src/tour.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `tour-rpc.ts` returns.
type R = Record<string, unknown>;

const step = (over: R = {}): R => ({
  kind: "why",
  title: "Why is this here?",
  command: "nimbus why src/a.ts",
  args: ["why", "src/a.ts"],
  reason: "most-changed file",
  ...over,
});

const plan = (over: R = {}): R => ({
  steps: [step()],
  more: [step({ kind: "owners" })],
  skipped: [{ kind: "oncall", reason: "no schedule indexed" }],
  t0: 1000,
  ...over,
});

describe("validateTourPlan", () => {
  test("accepts a plan and passes unknown keys through, nested too", () => {
    const out = validateTourPlan("tour.plan", {
      ...plan({ steps: [step({ future: 1 })] }),
      extra: 2,
    });
    expect(out.steps[0]?.args).toEqual(["why", "src/a.ts"]);
    expect(out.skipped[0]?.reason).toBe("no schedule indexed");
    expect((out.steps[0] as unknown as R)["future"]).toBe(1);
    expect((out as unknown as R)["extra"]).toBe(2);
  });

  test("an empty plan is valid, and an unknown step kind is kept", () => {
    const out = validateTourPlan(
      "tour.plan",
      plan({ steps: [step({ kind: "newkind" })], more: [], skipped: [] }),
    );
    expect(out.steps[0]?.kind).toBe("newkind");
    expect(out.more).toEqual([]);
  });

  test("rejects a non-object and each missing or mistyped field", () => {
    expect(() => validateTourPlan("tour.plan", null)).toThrow(IpcResponseError);
    for (const [k, v] of [
      ["steps", {}],
      ["more", "x"],
      ["skipped", null],
      ["t0", "1"],
    ] as const) {
      expect(() => validateTourPlan("tour.plan", plan({ [k]: v }))).toThrow(IpcResponseError);
    }
    for (const k of ["steps", "more", "skipped", "t0"]) {
      const { [k]: _gone, ...rest } = plan();
      expect(() => validateTourPlan("tour.plan", rest)).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["kind", 1],
      ["title", 1],
      ["command", 1],
      ["args", [1]],
      ["args", "x"],
      ["reason", 1],
    ] as const) {
      expect(() => validateTourPlan("tour.plan", plan({ steps: [step({ [k]: v })] }))).toThrow(
        IpcResponseError,
      );
    }
    expect(() =>
      validateTourPlan("tour.plan", plan({ skipped: [{ kind: "oncall", reason: 1 }] })),
    ).toThrow(IpcResponseError);
    expect(() => validateTourPlan("tour.plan", plan({ skipped: [{ reason: "r" }] }))).toThrow(
      IpcResponseError,
    );
  });
});

describe("a tour scoped to a folder", () => {
  test("a scoped plan's root is kept; an unscoped plan has none", () => {
    expect(validateTourPlan("tour.plan", plan({ root: "/repo/pkg" })).root).toBe("/repo/pkg");
    expect("root" in validateTourPlan("tour.plan", plan())).toBe(false);
  });

  test("a root that is not a string is refused", () => {
    expect(() => validateTourPlan("tour.plan", plan({ root: 1 }))).toThrow(IpcResponseError);
  });

  test("root goes on the wire beside steps, and is omitted when absent", async () => {
    const ipc = new FakeIpc([plan({ root: "C:\\repo" }), plan()]);
    const c = makeClient(ipc);
    await c.tourPlan({ root: "C:\\repo", steps: 4 });
    await c.tourPlan({ steps: 2 });
    expect(ipc.calls.map((x) => x.params)).toEqual([{ steps: 4, root: "C:\\repo" }, { steps: 2 }]);
  });

  test("the refusal token is exported", () => {
    expect(TOUR_ROOT_NOT_CONFIGURED).toBe("ERR_TOUR_ROOT_NOT_CONFIGURED");
  });
});

describe("NimbusClient.tourPlan", () => {
  test("no arguments: an empty object on the wire and no call options", async () => {
    const ipc = new FakeIpc([plan()]);
    const out = await makeClient(ipc).tourPlan();
    expect(out.t0).toBe(1000);
    expect(ipc.calls).toEqual([{ method: "tour.plan", params: {} }]);
    expect(Object.keys(ipc.calls[0]?.params as R)).toEqual([]);
    expect("opts" in (ipc.calls[0] as R)).toBe(false);
  });

  test("steps goes on the wire", async () => {
    const ipc = new FakeIpc([plan()]);
    await makeClient(ipc).tourPlan({ steps: 5 });
    expect(ipc.calls).toEqual([{ method: "tour.plan", params: { steps: 5 } }]);
  });

  test("timeoutMs is forwarded, and 0 (no timeout) is forwarded as 0", async () => {
    const ipc = new FakeIpc([plan(), plan()]);
    const c = makeClient(ipc);
    await c.tourPlan({}, { timeoutMs: 5000 });
    await c.tourPlan({}, { timeoutMs: 0 });
    expect(ipc.calls.map((x) => x.opts)).toEqual([{ timeoutMs: 5000 }, { timeoutMs: 0 }]);
  });

  test("an options object without timeoutMs forwards no call options", async () => {
    const ipc = new FakeIpc([plan()]);
    await makeClient(ipc).tourPlan({}, {});
    expect("opts" in (ipc.calls[0] as R)).toBe(false);
  });

  test("MockClient serves its fixture", async () => {
    const p = validateTourPlan("tour.plan", plan());
    expect(await new MockClient({ tourPlan: p }).tourPlan()).toEqual(p);
  });
});
