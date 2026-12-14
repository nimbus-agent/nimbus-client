import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import {
  standingFiresWireParams,
  validateStandingFires,
  validateStandingList,
  validateStandingShow,
  validateStandingSuggestions,
} from "../src/standing.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type R = Record<string, unknown>;

// Synthetic replies in the shape `standing-rpc.ts` (`viewOf`, `firesOf`, `suggestionView`) returns.
const rule = (over: R = {}): R => ({
  id: "sr_0123456789abcdef",
  state: "live",
  workflowId: "wf1",
  workflowName: "nightly",
  workflowSha256: "aa".repeat(32),
  stepIndex: 1,
  actionType: "slack.post",
  toolId: "slack_post",
  scope: {
    channel: { const: "#ops" },
    rows: { query: 0, column: "id" },
    text: { report: 2, part: "body" },
  },
  window: {
    days: [1, 2],
    from: "09:00",
    to: "17:00",
    tz: "UTC",
    label: "weekdays 09:00-17:00 UTC",
  },
  createdAt: 1,
  expiresAt: 2,
  maxActions: 100,
  actionsUsed: 3,
  lastFiredAt: 5,
  pausedAt: null,
  revokedAt: null,
  approvalAuditId: 9,
  ...over,
});

const fire = (over: R = {}): R => ({
  fireId: "sf_0123456789abcdef",
  ruleId: "sr_0123456789abcdef",
  firedAt: 7,
  actionType: "slack.post",
  matchedScopeSha256: "bb".repeat(32),
  audit: { id: 4, timestamp: 8, rowHash: "cc" },
  ...over,
});

const sugg = (over: R = {}): R => ({
  id: "ss_1",
  workflowId: "wf1",
  workflowName: "nightly",
  workflowSha256: "aa".repeat(32),
  stepIndex: 0,
  stepLabel: "post",
  toolId: null,
  streak: 5,
  createdAt: 3,
  status: "open",
  ...over,
});

const missing = (o: R, k: string): R => {
  const { [k]: _gone, ...rest } = o;
  return rest;
};

describe("validateStandingList / validateStandingShow", () => {
  test("accepts a rule with a window and every scope-entry arm, keeps unknown keys", () => {
    const out = validateStandingList("standing.list", {
      rules: [rule({ future: 1, scope: { a: { const: null, extra: 2 } } }), rule({ window: null })],
      more: true,
    });
    expect(out.rules[1]?.window).toBeNull();
    expect((out.rules[0] as R)["future"]).toBe(1);
    expect((out as R)["more"]).toBe(true);
    const full = validateStandingList("standing.list", { rules: [rule()] }).rules[0];
    expect(full?.scope["rows"]).toEqual({ query: 0, column: "id" });
    expect(full?.window?.label).toBe("weekdays 09:00-17:00 UTC");
  });

  test("keeps an unknown state and nullable workflowName, last-fired and paused/revoked marks", () => {
    const out = validateStandingShow("standing.show", {
      rule: rule({
        state: "later",
        workflowName: null,
        lastFiredAt: null,
        pausedAt: 5,
        revokedAt: 6,
      }),
    }).rule;
    expect(out.state).toBe("later");
    expect(out.workflowName).toBeNull();
    expect(out.pausedAt).toBe(5);
    expect(out.revokedAt).toBe(6);
  });

  test("rejects non-objects and a missing wrapper", () => {
    for (const bad of [null, [], 3, {}, { rules: {} }]) {
      expect(() => validateStandingList("standing.list", bad)).toThrow(IpcResponseError);
    }
    for (const bad of [null, {}, { rule: null }, { rule: [] }]) {
      expect(() => validateStandingShow("standing.show", bad)).toThrow(IpcResponseError);
    }
  });

  test("rejects each missing and each mistyped rule field", () => {
    for (const k of Object.keys(rule())) {
      expect(() => validateStandingShow("standing.show", { rule: missing(rule(), k) })).toThrow(
        IpcResponseError,
      );
    }
    for (const [k, v] of [
      ["id", 1],
      ["state", 1],
      ["workflowId", 1],
      ["workflowName", 1],
      ["workflowSha256", 1],
      ["stepIndex", "1"],
      ["actionType", 1],
      ["toolId", 1],
      ["scope", []],
      ["window", "x"],
      ["createdAt", "1"],
      ["expiresAt", "1"],
      ["maxActions", "1"],
      ["actionsUsed", "1"],
      ["lastFiredAt", "1"],
      ["pausedAt", "1"],
      ["revokedAt", "1"],
      ["approvalAuditId", "1"],
    ] as const) {
      expect(() => validateStandingShow("standing.show", { rule: rule({ [k]: v }) })).toThrow(
        IpcResponseError,
      );
    }
  });

  test("rejects a malformed scope entry and window", () => {
    for (const scope of [
      { a: {} },
      { a: "x" },
      { a: { query: "0", column: "c" } },
      { a: { query: 0 } },
      { a: { report: 1 } },
      { a: { report: "1", part: "body" } },
    ]) {
      expect(() => validateStandingShow("standing.show", { rule: rule({ scope }) })).toThrow(
        IpcResponseError,
      );
    }
    const w = { days: [1], from: "09:00", to: "10:00", tz: "UTC", label: "x" };
    for (const bad of [
      { ...w, days: [1, "2"] },
      { ...w, days: "1" },
      { ...w, from: 9 },
      { ...w, to: 9 },
      { ...w, tz: 9 },
      { ...w, label: 9 },
      missing(w, "label"),
    ]) {
      expect(() => validateStandingShow("standing.show", { rule: rule({ window: bad }) })).toThrow(
        IpcResponseError,
      );
    }
  });
});

describe("validateStandingFires", () => {
  test("accepts fires with and without an audit row, keeps unknown keys", () => {
    const out = validateStandingFires("standing.fires", {
      fires: [fire({ future: 1 }), fire({ audit: null })],
    });
    expect(out.fires[1]?.audit).toBeNull();
    expect(out.fires[0]?.audit?.rowHash).toBe("cc");
    expect((out.fires[0] as R)["future"]).toBe(1);
    expect(validateStandingFires("standing.fires", { fires: [] }).fires).toEqual([]);
  });

  test("rejects non-objects, each missing and each mistyped field", () => {
    for (const bad of [null, [], {}, { fires: {} }]) {
      expect(() => validateStandingFires("standing.fires", bad)).toThrow(IpcResponseError);
    }
    for (const k of Object.keys(fire())) {
      expect(() =>
        validateStandingFires("standing.fires", { fires: [missing(fire(), k)] }),
      ).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["fireId", 1],
      ["ruleId", 1],
      ["firedAt", "1"],
      ["actionType", 1],
      ["matchedScopeSha256", 1],
      ["audit", "x"],
      ["audit", { id: "1", timestamp: 1, rowHash: "x" }],
      ["audit", { id: 1, timestamp: "1", rowHash: "x" }],
      ["audit", { id: 1, timestamp: 1, rowHash: 1 }],
    ] as const) {
      expect(() => validateStandingFires("standing.fires", { fires: [fire({ [k]: v })] })).toThrow(
        IpcResponseError,
      );
    }
  });
});

describe("validateStandingSuggestions", () => {
  test("accepts suggestions (null and string toolId), keeps unknown keys and statuses", () => {
    const out = validateStandingSuggestions("standing.suggestions", {
      suggestions: [sugg({ future: 1, status: "later" }), sugg({ toolId: "slack_post" })],
    });
    expect(out.suggestions[0]?.toolId).toBeNull();
    expect(out.suggestions[0]?.status).toBe("later");
    expect(out.suggestions[1]?.toolId).toBe("slack_post");
    expect((out.suggestions[0] as R)["future"]).toBe(1);
  });

  test("rejects non-objects, each missing and each mistyped field", () => {
    for (const bad of [null, [], {}, { suggestions: {} }]) {
      expect(() => validateStandingSuggestions("standing.suggestions", bad)).toThrow(
        IpcResponseError,
      );
    }
    for (const k of Object.keys(sugg())) {
      expect(() =>
        validateStandingSuggestions("standing.suggestions", { suggestions: [missing(sugg(), k)] }),
      ).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["id", 1],
      ["workflowId", 1],
      ["workflowName", null],
      ["workflowSha256", 1],
      ["stepIndex", "0"],
      ["stepLabel", 1],
      ["toolId", 1],
      ["streak", "5"],
      ["createdAt", "1"],
      ["status", 1],
    ] as const) {
      expect(() =>
        validateStandingSuggestions("standing.suggestions", { suggestions: [sugg({ [k]: v })] }),
      ).toThrow(IpcResponseError);
    }
  });
});

describe("NimbusClient standing", () => {
  test("list, show, suggestions: wire calls", async () => {
    const ipc = new FakeIpc([{ rules: [rule()] }, { rule: rule() }, { suggestions: [sugg()] }]);
    const c = makeClient(ipc);
    expect((await c.standingList()).rules).toHaveLength(1);
    expect((await c.standingShow("sr_0123456789abcdef")).rule.id).toBe("sr_0123456789abcdef");
    expect((await c.standingSuggestions()).suggestions).toHaveLength(1);
    expect(ipc.calls).toEqual([
      { method: "standing.list", params: {} },
      { method: "standing.show", params: { id: "sr_0123456789abcdef" } },
      { method: "standing.suggestions", params: {} },
    ]);
  });

  test("fires: no id sends an empty object, an id goes on the wire", async () => {
    const ipc = new FakeIpc([{ fires: [] }, { fires: [fire()] }]);
    const c = makeClient(ipc);
    await c.standingFires();
    await c.standingFires({ id: "sr_0123456789abcdef" });
    expect(ipc.calls).toEqual([
      { method: "standing.fires", params: {} },
      { method: "standing.fires", params: { id: "sr_0123456789abcdef" } },
    ]);
    expect(Object.keys(standingFiresWireParams({}))).toEqual([]);
  });

  test("a malformed reply rejects", async () => {
    await expect(makeClient(new FakeIpc([{}])).standingList()).rejects.toThrow(IpcResponseError);
  });

  test("MockClient serves fixtures", async () => {
    const list = validateStandingList("standing.list", { rules: [rule()] });
    const show = validateStandingShow("standing.show", { rule: rule() });
    const fires = validateStandingFires("standing.fires", { fires: [fire()] });
    const sg = validateStandingSuggestions("standing.suggestions", { suggestions: [sugg()] });
    const m = new MockClient({
      standingList: list,
      standingShow: show,
      standingFires: fires,
      standingSuggestions: sg,
    });
    expect(await m.standingList()).toEqual(list);
    expect(await m.standingShow("x")).toEqual(show);
    expect(await m.standingFires()).toEqual(fires);
    expect(await m.standingSuggestions()).toEqual(sg);
  });
});
