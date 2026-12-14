import { describe, expect, test } from "bun:test";

import { memoryListWireParams, validateMemoryList } from "../src/memory.ts";
import { MockClient } from "../src/mock-client.ts";
import { tribalListWireParams, validateTribalList } from "../src/tribal.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type R = Record<string, unknown>;

// Synthetic replies in the shapes `memory-rpc.ts` (`MemoryListReply`) and `tribal/cluster-store.ts`
// (`TribalCluster`, as `tribal.list` returns it) carry.
const mem = (over: R = {}): R => ({
  id: "mem_0123456789abcdef",
  sessionId: "s1",
  summary: "talked about deploys",
  turnCount: 4,
  startedAt: 1,
  endedAt: 2,
  createdAt: 3,
  embedded: true,
  ...over,
});

const list = (over: R = {}): R => ({
  enabled: true,
  retentionDays: 90,
  pendingTurns: 2,
  total: 1,
  memories: [mem()],
  ...over,
});

const cluster = (over: R = {}): R => ({
  clusterId: "c1",
  representativeQuestion: "how do I deploy?",
  representativeVec: { "0": 0.25, "1": -0.5 },
  occurrenceCount: 3,
  firstSeen: 1,
  lastSeen: 2,
  status: "suggested",
  channelId: "C1",
  platform: "slack",
  suggestedAt: 2,
  cooldownUntil: null,
  capturedPageRef: null,
  ...over,
});

const missing = (o: R, k: string): R => {
  const { [k]: _gone, ...rest } = o;
  return rest;
};

describe("validateMemoryList", () => {
  test("accepts a page, keeps unknown keys on the reply and on a memory", () => {
    const out = validateMemoryList("memory.list", list({ memories: [mem({ x: 1 })], more: true }));
    expect(out.total).toBe(1);
    expect(out.memories[0]?.embedded).toBe(true);
    expect((out.memories[0] as R)["x"]).toBe(1);
    expect((out as R)["more"]).toBe(true);
  });

  test("rejects non-objects and a non-array memories", () => {
    for (const bad of [null, [], 3, list({ memories: {} })]) {
      expect(() => validateMemoryList("memory.list", bad)).toThrow(IpcResponseError);
    }
  });

  test("rejects each missing and each mistyped field, on the reply and on a memory", () => {
    for (const k of Object.keys(list())) {
      expect(() => validateMemoryList("memory.list", missing(list(), k))).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["enabled", "yes"],
      ["retentionDays", "90"],
      ["pendingTurns", null],
      ["total", "1"],
    ] as const) {
      expect(() => validateMemoryList("memory.list", list({ [k]: v }))).toThrow(IpcResponseError);
    }
    for (const k of Object.keys(mem())) {
      expect(() =>
        validateMemoryList("memory.list", list({ memories: [missing(mem(), k)] })),
      ).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["id", 1],
      ["sessionId", null],
      ["summary", 1],
      ["turnCount", "4"],
      ["startedAt", "1"],
      ["endedAt", "2"],
      ["createdAt", "3"],
      ["embedded", 1],
    ] as const) {
      expect(() =>
        validateMemoryList("memory.list", list({ memories: [mem({ [k]: v })] })),
      ).toThrow(IpcResponseError);
    }
  });
});

describe("validateTribalList", () => {
  test("drops representativeVec from a copy, never from the wire object; keeps unknown keys", () => {
    const wire = [cluster({ future: 1 }), cluster({ representativeVec: null, status: "later" })];
    const out = validateTribalList("tribal.list", wire);
    expect("representativeVec" in (out[0] as R)).toBe(false);
    expect("representativeVec" in (out[1] as R)).toBe(false);
    expect((out[0] as R)["future"]).toBe(1);
    expect(out[1]?.status).toBe("later");
    expect((wire[0] as R)["representativeVec"]).toEqual({ "0": 0.25, "1": -0.5 });
    expect("representativeVec" in (wire[1] as R)).toBe(true);
  });

  test("accepts a row without representativeVec and the nullable fields set", () => {
    const out = validateTribalList("tribal.list", [
      missing(
        cluster({ cooldownUntil: 9, capturedPageRef: "page-1", suggestedAt: null }),
        "representativeVec",
      ),
    ]);
    expect(out[0]?.capturedPageRef).toBe("page-1");
    expect(out[0]?.cooldownUntil).toBe(9);
    expect(out[0]?.suggestedAt).toBeNull();
  });

  test("rejects a non-array, a non-object row, and each missing and mistyped field", () => {
    for (const bad of [null, {}, [null], [3]]) {
      expect(() => validateTribalList("tribal.list", bad)).toThrow(IpcResponseError);
    }
    for (const k of Object.keys(cluster()).filter((k) => k !== "representativeVec")) {
      expect(() => validateTribalList("tribal.list", [missing(cluster(), k)])).toThrow(
        IpcResponseError,
      );
    }
    for (const [k, v] of [
      ["clusterId", 1],
      ["representativeQuestion", null],
      ["occurrenceCount", "3"],
      ["firstSeen", "1"],
      ["lastSeen", null],
      ["status", 1],
      ["channelId", 1],
      ["platform", 1],
      ["suggestedAt", "2"],
      ["cooldownUntil", "x"],
      ["capturedPageRef", 1],
    ] as const) {
      expect(() => validateTribalList("tribal.list", [cluster({ [k]: v })])).toThrow(
        IpcResponseError,
      );
    }
  });
});

describe("wire params", () => {
  test("memory.list and tribal.list omit absent fields", () => {
    expect(memoryListWireParams({})).toEqual({});
    expect(memoryListWireParams({ limit: 5 })).toEqual({ limit: 5 });
    expect(memoryListWireParams({ offset: 0 })).toEqual({ offset: 0 });
    expect(tribalListWireParams({})).toEqual({});
    expect(tribalListWireParams({ status: "captured" })).toEqual({ status: "captured" });
  });
});

describe("NimbusClient memory and tribal", () => {
  test("memoryList sends its params and no options", async () => {
    const ipc = new FakeIpc([list(), list()]);
    const c = makeClient(ipc);
    await c.memoryList();
    const out = await c.memoryList({ limit: 10, offset: 20 });
    expect(out.memories).toHaveLength(1);
    expect(ipc.calls).toEqual([
      { method: "memory.list", params: {} },
      { method: "memory.list", params: { limit: 10, offset: 20 } },
    ]);
  });

  test("tribalList sends its params and returns rows without the embedding", async () => {
    const ipc = new FakeIpc([[cluster()], []]);
    const c = makeClient(ipc);
    const out = await c.tribalList();
    expect(await c.tribalList({ status: "pending" })).toEqual([]);
    expect("representativeVec" in (out[0] as R)).toBe(false);
    expect(ipc.calls).toEqual([
      { method: "tribal.list", params: {} },
      { method: "tribal.list", params: { status: "pending" } },
    ]);
  });

  test("a malformed reply rejects", async () => {
    const ipc = new FakeIpc([{ enabled: true }, {}]);
    const c = makeClient(ipc);
    await expect(c.memoryList()).rejects.toThrow(IpcResponseError);
    await expect(c.tribalList()).rejects.toThrow(IpcResponseError);
  });

  test("MockClient serves fixtures", async () => {
    const m = new MockClient({ memoryList: validateMemoryList("m", list()), tribalList: [] });
    expect((await m.memoryList({ limit: 1 })).total).toBe(1);
    expect(await m.tribalList({ status: "dismissed" })).toEqual([]);
  });
});
