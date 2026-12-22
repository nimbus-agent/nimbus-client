import { describe, expect, test } from "bun:test";

import {
  APPROVALS_CHANGED_METHOD,
  type ApprovalsChanged,
  readApprovalsChanged,
  validateApprovalsGet,
  validateApprovalsList,
} from "../src/approvals.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type R = Record<string, unknown>;

// Synthetic replies in the shape `approvals-rpc.ts` (`listView`, `getView`) returns.
const proposal = (over: R = {}): R => ({
  id: "cap_1",
  actionType: "slack.post",
  wave: 2,
  typedConfirm: false,
  label: "Agent kit",
  labelSource: "declared",
  summary: "post a message",
  createdAt: 1000,
  expiresAt: 2000,
  ...over,
});

const detail = (over: R = {}): R => ({
  id: "cap_1",
  state: "proposed",
  actionType: "slack.post",
  wave: null,
  typedConfirm: true,
  label: null,
  labelSource: "kit",
  summary: "post a message",
  createdAt: 1000,
  expiresAt: 2000,
  inputLines: ["channel: #ops", "text: hi"],
  note: "the typed preview appears when you approve",
  ...over,
});

describe("validateApprovalsList", () => {
  test("accepts proposals, keeps unknown keys and an unknown labelSource", () => {
    const out = validateApprovalsList("approvals.list", {
      proposals: [proposal({ future: 1, labelSource: "other", wave: null, label: null })],
      extra: true,
    });
    expect(out.proposals[0]?.id).toBe("cap_1");
    expect(out.proposals[0]?.labelSource).toBe("other");
    expect(out.proposals[0]?.wave).toBeNull();
    expect((out.proposals[0] as R)["future"]).toBe(1);
    expect((out as R)["extra"]).toBe(true);
  });

  test("accepts an empty queue", () => {
    expect(validateApprovalsList("approvals.list", { proposals: [] }).proposals).toEqual([]);
  });

  test("rejects a non-object, a missing proposals and a non-array", () => {
    for (const bad of [null, 3, [], {}, { proposals: {} }]) {
      expect(() => validateApprovalsList("approvals.list", bad)).toThrow(IpcResponseError);
    }
  });

  test("rejects each missing and each mistyped proposal field", () => {
    for (const k of Object.keys(proposal())) {
      const { [k]: _gone, ...rest } = proposal();
      expect(() => validateApprovalsList("approvals.list", { proposals: [rest] })).toThrow(
        IpcResponseError,
      );
    }
    for (const [k, v] of [
      ["id", 1],
      ["actionType", 1],
      ["wave", "2"],
      ["typedConfirm", "no"],
      ["label", 1],
      ["labelSource", 1],
      ["summary", 1],
      ["createdAt", "1"],
      ["expiresAt", null],
    ] as const) {
      expect(() =>
        validateApprovalsList("approvals.list", { proposals: [proposal({ [k]: v })] }),
      ).toThrow(IpcResponseError);
    }
  });
});

describe("validateApprovalsGet", () => {
  test("accepts a detail, a null expiry, and keeps unknown keys and states", () => {
    const out = validateApprovalsGet("approvals.get", detail({ future: 1, state: "later" }));
    expect(out.inputLines).toEqual(["channel: #ops", "text: hi"]);
    expect(out.state).toBe("later");
    expect(validateApprovalsGet("approvals.get", detail({ expiresAt: null })).expiresAt).toBeNull();
    expect((out as R)["future"]).toBe(1);
  });

  test("rejects a non-object", () => {
    for (const bad of [null, undefined, "x", []]) {
      expect(() => validateApprovalsGet("approvals.get", bad)).toThrow(IpcResponseError);
    }
  });

  test("rejects each missing and each mistyped field", () => {
    for (const k of Object.keys(detail())) {
      const { [k]: _gone, ...rest } = detail();
      expect(() => validateApprovalsGet("approvals.get", rest)).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["id", 1],
      ["state", 1],
      ["actionType", 1],
      ["wave", "x"],
      ["typedConfirm", 1],
      ["label", 1],
      ["labelSource", 1],
      ["summary", 1],
      ["createdAt", "1"],
      ["expiresAt", "1"],
      ["inputLines", "x"],
      ["inputLines", [1]],
      ["note", 1],
    ] as const) {
      expect(() => validateApprovalsGet("approvals.get", detail({ [k]: v }))).toThrow(
        IpcResponseError,
      );
    }
  });
});

describe("NimbusClient approvals", () => {
  test("approvalsList sends an empty object", async () => {
    const ipc = new FakeIpc([{ proposals: [proposal()] }]);
    const out = await makeClient(ipc).approvalsList();
    expect(ipc.calls).toEqual([{ method: "approvals.list", params: {} }]);
    expect(out.proposals).toHaveLength(1);
  });

  test("approvalsGet sends the id", async () => {
    const ipc = new FakeIpc([detail()]);
    const out = await makeClient(ipc).approvalsGet("cap_1");
    expect(ipc.calls).toEqual([{ method: "approvals.get", params: { id: "cap_1" } }]);
    expect(out.state).toBe("proposed");
  });

  test("a malformed reply rejects", async () => {
    await expect(makeClient(new FakeIpc([{}])).approvalsList()).rejects.toThrow(IpcResponseError);
    await expect(makeClient(new FakeIpc([{}])).approvalsGet("x")).rejects.toThrow(IpcResponseError);
  });

  test("MockClient serves its fixtures", async () => {
    const l = validateApprovalsList("approvals.list", { proposals: [proposal()] });
    const g = validateApprovalsGet("approvals.get", detail());
    const m = new MockClient({ approvalsList: l, approvalsGet: g });
    expect(await m.approvalsList()).toEqual(l);
    expect(await m.approvalsGet("cap_1")).toEqual(g);
  });
});

describe("approvals.changed", () => {
  test("readApprovalsChanged keeps the count and the earliest expiry, null included", () => {
    expect(readApprovalsChanged({ pending: 2, nextExpiresAt: 5000 })).toEqual({
      pending: 2,
      nextExpiresAt: 5000,
    });
    expect(readApprovalsChanged({ pending: 0, nextExpiresAt: null })).toEqual({
      pending: 0,
      nextExpiresAt: null,
    });
  });

  test("a malformed event is dropped, never thrown", () => {
    for (const bad of [
      null,
      "x",
      [],
      {},
      { pending: -1, nextExpiresAt: null },
      { pending: 1.5, nextExpiresAt: null },
      { pending: "1", nextExpiresAt: null },
      { pending: 1 },
      { pending: 1, nextExpiresAt: "soon" },
      { pending: 1, nextExpiresAt: Number.NaN },
    ]) {
      expect(readApprovalsChanged(bad)).toBeNull();
    }
  });

  test("subscribeApprovalsChanged hands over each well-formed event until disposed", () => {
    const ipc = new FakeIpc([]);
    const seen: ApprovalsChanged[] = [];
    const sub = makeClient(ipc).subscribeApprovalsChanged((ev) => seen.push(ev));
    ipc.emit(APPROVALS_CHANGED_METHOD, { pending: 1, nextExpiresAt: 9 });
    ipc.emit(APPROVALS_CHANGED_METHOD, { pending: "bad" });
    ipc.emit("gateway.event", { pending: 3, nextExpiresAt: null });
    sub.dispose();
    ipc.emit(APPROVALS_CHANGED_METHOD, { pending: 0, nextExpiresAt: null });
    expect(APPROVALS_CHANGED_METHOD).toBe("approvals.changed");
    expect(seen).toEqual([{ pending: 1, nextExpiresAt: 9 }]);
  });

  test("MockClient's subscription never fires and disposes", () => {
    const seen: unknown[] = [];
    new MockClient({}).subscribeApprovalsChanged((ev) => seen.push(ev)).dispose();
    expect(seen).toEqual([]);
  });
});
