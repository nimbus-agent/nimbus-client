import { describe, expect, test } from "bun:test";

import type { BriefingReady, IncidentAssembled } from "../src/index.ts";
import { MockClient } from "../src/mock-client.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

const event = (kind: string, payload: unknown, ts: unknown = 7) => ({ kind, ts, payload });

describe("subscribeIncidentAssembled", () => {
  const good = { recordId: "inc_1", version: 2, status: "open" };
  const KIND = "incident.assembled";

  test("delivers its own kind until disposed", () => {
    const ipc = new FakeIpc();
    const seen: IncidentAssembled[] = [];
    const sub = makeClient(ipc).subscribeIncidentAssembled((ev) => seen.push(ev));
    ipc.emit("gateway.event", event("briefing.ready", good));
    ipc.emit("gateway.event", event(KIND, { ...good, future: 1 }));
    expect(seen).toEqual([{ ...good, ts: 7 }]);
    sub.dispose();
    ipc.emit("gateway.event", event(KIND, good));
    expect(seen).toHaveLength(1);
  });

  test("drops a malformed event", () => {
    const ipc = new FakeIpc();
    const seen: IncidentAssembled[] = [];
    makeClient(ipc).subscribeIncidentAssembled((ev) => seen.push(ev));
    for (const bad of [
      null,
      [],
      event(KIND, null),
      event(KIND, []),
      event(KIND, good, "now"),
      event(KIND, { ...good, recordId: 1 }),
      event(KIND, { ...good, version: 1.5 }),
      event(KIND, { ...good, status: null }),
    ]) {
      ipc.emit("gateway.event", bad);
    }
    expect(seen).toEqual([]);
  });
});

describe("subscribeBriefingReady", () => {
  const good = { runId: "r1", firedBy: "schedule", headline: "2 waiting", counts: { mail: 2 } };
  const KIND = "briefing.ready";

  test("delivers its own kind until disposed, keeping an unknown firedBy", () => {
    const ipc = new FakeIpc();
    const seen: BriefingReady[] = [];
    const sub = makeClient(ipc).subscribeBriefingReady((ev) => seen.push(ev));
    ipc.emit("gateway.event", event("incident.assembled", good));
    ipc.emit("gateway.event", event(KIND, good));
    ipc.emit("gateway.event", event(KIND, { ...good, firedBy: "webhook" }));
    expect(seen).toEqual([
      { ...good, ts: 7 },
      { ...good, firedBy: "webhook", ts: 7 },
    ]);
    sub.dispose();
    ipc.emit("gateway.event", event(KIND, good));
    expect(seen).toHaveLength(2);
  });

  test("unreadable counts are left out without losing the event", () => {
    const ipc = new FakeIpc();
    const seen: BriefingReady[] = [];
    makeClient(ipc).subscribeBriefingReady((ev) => seen.push(ev));
    for (const counts of [{ mail: 2, prs: "3" }, undefined, null, [1, 2]]) {
      ipc.emit("gateway.event", event(KIND, { ...good, counts }));
    }
    expect(seen.map((ev) => ev.counts)).toEqual([{ mail: 2 }, {}, {}, {}]);
  });

  test("drops a malformed event", () => {
    const ipc = new FakeIpc();
    const seen: BriefingReady[] = [];
    makeClient(ipc).subscribeBriefingReady((ev) => seen.push(ev));
    for (const over of [{ runId: 1 }, { firedBy: null }, { headline: undefined }]) {
      ipc.emit("gateway.event", event(KIND, { ...good, ...over }));
    }
    expect(seen).toEqual([]);
  });
});

test("the mock's subscriptions never fire and dispose cleanly", async () => {
  const fired: unknown[] = [];
  const c = new MockClient();
  const subs = [
    c.subscribeIncidentAssembled((ev) => fired.push(ev)),
    c.subscribeBriefingReady((ev) => fired.push(ev)),
  ];
  // A timer turn, so a delivery deferred by a microtask or a zero delay would have landed.
  const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
  await turn();
  for (const sub of subs) {
    expect(() => sub.dispose()).not.toThrow();
    expect(() => sub.dispose()).not.toThrow();
  }
  await turn();
  // Counted: Bun's toEqual([]) also accepts [undefined], a delivery with no event.
  expect(fired).toHaveLength(0);
});
