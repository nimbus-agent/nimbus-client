import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { validateWatcherHistory, validateWatcherList } from "../src/watchers.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

const watcher = {
  id: "w1",
  name: "deploys",
  enabled: 1,
  condition_type: "graph",
  condition_json: "{}",
  action_type: "notify",
  action_json: "{}",
  created_at: 1,
  last_checked_at: 2,
  last_fired_at: null,
  graph_predicate_json: null,
  later_column: "kept",
};
const event = { firedAt: 3, conditionSnapshot: "{}", actionResult: null };

describe("the watcher guards", () => {
  test("accept a reply unchanged, null fields and unknown keys included", () => {
    expect(validateWatcherList("m", { watchers: [watcher] })).toEqual({ watchers: [watcher] });
    expect(validateWatcherHistory("m", { events: [event] })).toEqual({ events: [event] });
  });

  test("refuse each field when mistyped or missing", () => {
    const { later_column: _l, ...typed } = watcher;
    for (const key of Object.keys(typed)) {
      for (const bad of [Symbol("bad"), undefined]) {
        const run = () => validateWatcherList("m", { watchers: [{ ...watcher, [key]: bad }] });
        expect(run, key).toThrow(IpcResponseError);
      }
    }
    for (const key of Object.keys(event)) {
      const run = () => validateWatcherHistory("m", { events: [{ ...event, [key]: undefined }] });
      expect(run, key).toThrow(IpcResponseError);
    }
    expect(() => validateWatcherList("m", {})).toThrow(IpcResponseError);
    expect(() => validateWatcherHistory("m", {})).toThrow(IpcResponseError);
  });
});

test("the methods send the wire params, with a default limit", async () => {
  const ipc = new FakeIpc([{ watchers: [] }, { events: [] }, { events: [] }]);
  const c = makeClient(ipc);
  await c.watcherList();
  await c.watcherHistory({ watcherId: "w1" });
  await c.watcherHistory({ watcherId: "w1", limit: 500 });
  expect(ipc.calls).toEqual([
    { method: "watcher.list", params: {} },
    { method: "watcher.listHistory", params: { watcherId: "w1", limit: 50 } },
    { method: "watcher.listHistory", params: { watcherId: "w1", limit: 500 } },
  ]);
});

test("a bad id or limit is refused before anything is sent, by the mock too", async () => {
  const ipc = new FakeIpc();
  const bad = [
    { watcherId: "" },
    ...[0, 501, 1.5, Number.NaN].map((limit) => ({ watcherId: "w1", limit })),
  ];
  for (const params of bad) {
    await expect(makeClient(ipc).watcherHistory(params)).rejects.toThrow(RangeError);
    await expect(new MockClient().watcherHistory(params)).rejects.toThrow(RangeError);
  }
  expect(ipc.calls).toEqual([]);
});

test("the mock answers its defaults and its fixtures", async () => {
  const empty = new MockClient();
  expect(await empty.watcherList()).toEqual({ watchers: [] });
  expect(await empty.watcherHistory({ watcherId: "w1" })).toEqual({ events: [] });
  const c = new MockClient({
    watcherList: { watchers: [watcher] },
    watcherHistory: { events: [event] },
  });
  expect(await c.watcherList()).toEqual({ watchers: [watcher] });
  expect(await c.watcherHistory({ watcherId: "w1" })).toEqual({ events: [event] });
});

test("each method refuses a malformed reply", async () => {
  const c = makeClient(new FakeIpc([{}, {}]));
  await expect(c.watcherList()).rejects.toThrow(IpcResponseError);
  await expect(c.watcherHistory({ watcherId: "w1" })).rejects.toThrow(IpcResponseError);
});
