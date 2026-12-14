import { describe, expect, test } from "bun:test";

import { validateFlagsList, validateFlagsShow } from "../src/flags.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `flags-rpc.ts` returns.
function flag(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "launchdarkly:abc",
    service: "launchdarkly",
    key: "new-checkout",
    title: "New checkout",
    url: null,
    environments: ["prod"],
    updatedAt: 1000,
    verdict: "stale",
    rules: ["on-everywhere-unchanged"],
    ...over,
  };
}

const report = () => ({
  stale: 1,
  fresh: 2,
  unverifiable: 0,
  cannotJudge: { no_environment_state: 3 },
  archived: 0,
  notApplicable: 0,
});

const list = (over: Record<string, unknown> = {}) => ({
  flags: [flag()],
  matched: 1,
  report: report(),
  staleAfterDays: 90,
  ...over,
});

const M = "flags.list";

describe("validateFlagsList", () => {
  test("accepts a reply, with and without a note, and keeps unknown keys", () => {
    const out = validateFlagsList(M, list({ extra: 1, flags: [flag({ future: 2 })] }));
    expect(out.note).toBeUndefined();
    expect("note" in out).toBe(false);
    expect((out as Record<string, unknown>)["extra"]).toBe(1);
    expect((out.flags[0] as unknown as Record<string, unknown>)["future"]).toBe(2);
    expect(out.report.cannotJudge).toEqual({ no_environment_state: 3 });
    expect(validateFlagsList(M, list({ note: "binds none" })).note).toBe("binds none");
  });

  test("keeps an unknown verdict and rule as strings; url may be a string", () => {
    const out = validateFlagsList(
      M,
      list({
        flags: [
          flag({ verdict: "novel", rules: ["novel-rule"], url: "https://x", updatedAt: null }),
        ],
      }),
    );
    expect(out.flags[0]?.verdict).toBe("novel");
    expect(out.flags[0]?.rules).toEqual(["novel-rule"]);
    expect(out.flags[0]?.url).toBe("https://x");
    expect(out.flags[0]?.updatedAt).toBeNull();
  });

  test("rejects a missing top-level field and a mistyped one", () => {
    for (const k of ["flags", "matched", "report", "staleAfterDays"]) {
      const r = list() as Record<string, unknown>;
      delete r[k];
      expect(() => validateFlagsList(M, r)).toThrow(IpcResponseError);
    }
    expect(() => validateFlagsList(M, list({ matched: "1" }))).toThrow(IpcResponseError);
    expect(() => validateFlagsList(M, undefined)).toThrow(IpcResponseError);
  });

  test("rejects a mistyped optional note, null included", () => {
    expect(() => validateFlagsList(M, list({ note: 3 }))).toThrow(IpcResponseError);
    expect(() => validateFlagsList(M, list({ note: null }))).toThrow(IpcResponseError);
  });

  test("rejects each missing or mistyped flag field", () => {
    for (const k of Object.keys(flag())) {
      const f = flag();
      delete f[k];
      expect(() => validateFlagsList(M, list({ flags: [f] }))).toThrow(IpcResponseError);
    }
    const bad: Record<string, unknown> = {
      id: 1,
      service: 1,
      key: 1,
      title: 1,
      url: 1,
      environments: [1],
      updatedAt: "x",
      verdict: 1,
      rules: "x",
    };
    for (const [k, v] of Object.entries(bad)) {
      expect(() => validateFlagsList(M, list({ flags: [flag({ [k]: v })] }))).toThrow(
        IpcResponseError,
      );
    }
  });

  test("rejects a missing or mistyped report field", () => {
    for (const k of Object.keys(report())) {
      const r = report() as Record<string, unknown>;
      delete r[k];
      expect(() => validateFlagsList(M, list({ report: r }))).toThrow(IpcResponseError);
    }
    expect(() =>
      validateFlagsList(M, list({ report: { ...report(), cannotJudge: { a: "x" } } })),
    ).toThrow(IpcResponseError);
    expect(() => validateFlagsList(M, list({ report: { ...report(), fresh: "2" } }))).toThrow(
      IpcResponseError,
    );
  });
});

describe("validateFlagsShow", () => {
  test("accepts a flag with its metadata and the null arm", () => {
    expect(validateFlagsShow("flags.show", { flag: null })).toEqual({ flag: null });
    const out = validateFlagsShow("flags.show", {
      flag: flag({ envStates: { prod: "on" }, tags: ["a"], temporary: true, other: 1 }),
      extra: 2,
    });
    expect(out.flag?.envStates).toEqual({ prod: "on" });
    expect(out.flag?.tags).toEqual(["a"]);
    expect((out.flag as unknown as Record<string, unknown>)["other"]).toBe(1);
    expect((out as Record<string, unknown>)["extra"]).toBe(2);
  });

  test("rejects a missing or malformed flag", () => {
    expect(() => validateFlagsShow("flags.show", {})).toThrow(IpcResponseError);
    expect(() => validateFlagsShow("flags.show", { flag: "x" })).toThrow(IpcResponseError);
    expect(() => validateFlagsShow("flags.show", { flag: flag({ key: 1 }) })).toThrow(
      IpcResponseError,
    );
  });
});

describe("flagsList / flagsShow", () => {
  test("flagsList sends the filters", async () => {
    const ipc = new FakeIpc([list()]);
    const out = await makeClient(ipc).flagsList({
      stale: true,
      service: "launchdarkly",
      environment: "prod",
      limit: 10,
    });
    expect(ipc.calls[0]).toEqual({
      method: "flags.list",
      params: { stale: true, service: "launchdarkly", environment: "prod", limit: 10 },
    });
    expect(out.flags).toHaveLength(1);
  });

  test("flagsList with no params, and flagsShow both arms", async () => {
    const ipc = new FakeIpc([list(), { flag: flag() }, { flag: null }]);
    const c = makeClient(ipc);
    await c.flagsList();
    expect(JSON.parse(JSON.stringify(ipc.calls[0]?.params))).toEqual({});
    expect((await c.flagsShow("launchdarkly:new-checkout")).flag?.key).toBe("new-checkout");
    expect(await c.flagsShow("nope")).toEqual({ flag: null });
    expect(ipc.calls[1]).toEqual({
      method: "flags.show",
      params: { key: "launchdarkly:new-checkout" },
    });
  });

  test("a malformed reply throws IpcResponseError", async () => {
    const c = makeClient(new FakeIpc([{ flags: 1 }, {}]));
    await expect(c.flagsList()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.flagsShow("a")).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient flags", () => {
  test("defaults and fixtures", async () => {
    const m = new MockClient();
    expect((await m.flagsList()).flags).toEqual([]);
    expect(await m.flagsShow("x")).toEqual({ flag: null });
    const l = validateFlagsList("t", list());
    expect(await new MockClient({ flagsList: l }).flagsList()).toBe(l);
    const s = validateFlagsShow("t", { flag: flag() });
    expect(await new MockClient({ flagsShow: s }).flagsShow("k")).toBe(s);
  });
});
