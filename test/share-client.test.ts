// The share methods on the client and the mock, including share approval.

import { describe, expect, test } from "bun:test";
import { MockClient } from "../src/mock-client.ts";
import { validateShareApprovalRespond } from "../src/share.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";
import { type R, rec, replay, row, verify } from "./_share-wire.ts";

describe("NimbusClient share", () => {
  test("create, verify and replay forward timeoutMs only when given (0 too)", async () => {
    const ipc = new FakeIpc([
      { status: "rejected" },
      { status: "ok", contentHash: "h", delivered: true },
      verify(),
      verify({ ok: false }),
      replay(),
      replay(),
    ]);
    const c = makeClient(ipc);
    expect(await c.shareCreate({ sessionId: "s" })).toEqual({ status: "rejected" });
    const ok = await c.shareCreate(
      { sessionId: "s", sink: { type: "peer", peerId: "p" } },
      { timeoutMs: 0 },
    );
    expect(ok).toEqual({ status: "ok", contentHash: "h", delivered: true });
    await c.shareVerify({ bytesB64: "AA==" });
    await c.shareVerify({ input: "/tmp/s.json" }, { timeoutMs: 5000 });
    await c.shareReplay({ input: "/tmp/s.json" }, {});
    await c.shareReplay({ bytesB64: "AA==", allowUnsigned: true }, { timeoutMs: 1 });
    expect(ipc.calls).toEqual([
      { method: "share.create", params: { sessionId: "s" } },
      {
        method: "share.create",
        params: { sessionId: "s", sink: { type: "peer", peerId: "p" } },
        opts: { timeoutMs: 0 },
      },
      { method: "share.verify", params: { bytesB64: "AA==" } },
      { method: "share.verify", params: { input: "/tmp/s.json" }, opts: { timeoutMs: 5000 } },
      { method: "share.replay", params: { input: "/tmp/s.json" } },
      {
        method: "share.replay",
        params: { bytesB64: "AA==", allowUnsigned: true },
        opts: { timeoutMs: 1 },
      },
    ]);
  });

  test("the reads, pubkey and prune send their params and no options", async () => {
    const ipc = new FakeIpc([
      { shares: [] },
      { shares: [rec()] },
      { inbox: [] },
      { inbox: [row()] },
      { pubkey: "pk" },
      { removed: 0 },
    ]);
    ipc.setResponse("share.get", { share: null });
    const c = makeClient(ipc);
    await c.shareList();
    expect((await c.shareList({ includeExpired: true })).shares).toHaveLength(1);
    await c.shareInbox();
    const inbox = await c.shareInbox({ all: true });
    expect(inbox.inbox).toHaveLength(1);
    expect(inbox.invalid).toEqual([]);
    expect(await c.shareGet("h9")).toEqual({ share: null });
    expect(await c.sharePubkey()).toEqual({ pubkey: "pk" });
    expect(await c.sharePrune()).toEqual({ removed: 0 });
    expect(ipc.calls).toEqual([
      { method: "share.list", params: {} },
      { method: "share.list", params: { includeExpired: true } },
      { method: "share.inbox", params: {} },
      { method: "share.inbox", params: { all: true } },
      { method: "share.get", params: { contentHash: "h9" } },
      { method: "share.pubkey", params: {} },
      { method: "share.prune", params: {} },
    ]);
  });

  test("a malformed reply rejects", async () => {
    const ipc = new FakeIpc([{ status: "maybe" }]);
    await expect(makeClient(ipc).shareCreate({ sessionId: "s" })).rejects.toThrow(IpcResponseError);
  });

  test("MockClient serves fixtures", async () => {
    const m = new MockClient({
      shareCreate: { status: "ok", contentHash: "h" },
      shareGet: { share: null },
      sharePrune: { removed: 4 },
    });
    expect(await m.shareCreate({ sessionId: "s" }, { timeoutMs: 1 })).toEqual({
      status: "ok",
      contentHash: "h",
    });
    expect(await m.sharePrune()).toEqual({ removed: 4 });
  });
});

describe("share approval (Nimbus#2483)", () => {
  const req = (over: R = {}): R => ({
    requestId: "q1",
    sessionId: "s1",
    kind: "transcript",
    preview: { turns: [] },
    redactionSet: ["email"],
    sink: "file",
    destination: "/tmp/out.json",
    ...over,
  });

  test("validateShareApprovalRespond reads matched and keeps unknown keys", () => {
    expect(validateShareApprovalRespond("m", { matched: true }).matched).toBe(true);
    const out = validateShareApprovalRespond("m", { matched: false, extra: 1 });
    expect(out.matched).toBe(false);
    expect((out as R)["extra"]).toBe(1);
    for (const bad of [null, {}, { matched: "true" }]) {
      expect(() => validateShareApprovalRespond("m", bad)).toThrow(IpcResponseError);
    }
  });

  test("shareApprovalRespond sends exactly requestId and approved", async () => {
    const ipc = new FakeIpc([{ matched: true }, {}]);
    const c = makeClient(ipc);
    expect(await c.shareApprovalRespond({ requestId: "q1", approved: false })).toEqual({
      matched: true,
    });
    expect(ipc.calls[0]).toEqual({
      method: "share.approvalRespond",
      params: { requestId: "q1", approved: false },
    });
    await expect(
      c.shareApprovalRespond({ requestId: "q1", approved: true }),
    ).rejects.toBeInstanceOf(IpcResponseError);
  });

  test("subscribeShareApprovalRequest delivers a well-formed request, unknown keys kept", () => {
    const ipc = new FakeIpc();
    const seen: unknown[] = [];
    makeClient(ipc).subscribeShareApprovalRequest((r) => seen.push(r));
    ipc.emit("share.approvalRequest", req({ extra: 1 }));
    ipc.emit(
      "share.approvalRequest",
      req({ destination: null, kind: "forward", contentHash: "h" }),
    );
    expect(seen).toHaveLength(2);
    const [a, b] = seen as R[];
    expect(a?.["extra"]).toBe(1);
    expect(a?.["destination"]).toBe("/tmp/out.json");
    expect("contentHash" in (a ?? {})).toBe(false);
    expect(b?.["destination"]).toBeNull();
    expect(b?.["contentHash"]).toBe("h");
  });

  test("a malformed or pre-#2483 request is dropped", () => {
    const ipc = new FakeIpc();
    const seen: unknown[] = [];
    makeClient(ipc).subscribeShareApprovalRequest((r) => seen.push(r));
    const noDest = req();
    delete noDest["destination"];
    const bad: unknown[] = [
      null,
      "x",
      [req()],
      noDest,
      req({ redactionSet: [1] }),
      req({ contentHash: null }),
    ];
    for (const k of ["requestId", "sessionId", "kind", "sink", "redactionSet"]) {
      const r = req();
      delete r[k];
      bad.push(r);
    }
    bad.push(req({ destination: 5 }), req({ requestId: 1 }));
    for (const b of bad) ipc.emit("share.approvalRequest", b);
    expect(seen).toEqual([]);
  });

  test("dispose stops one subscriber and leaves another", () => {
    const ipc = new FakeIpc();
    const c = makeClient(ipc);
    const one: unknown[] = [];
    const two: unknown[] = [];
    const s1 = c.subscribeShareApprovalRequest((r) => one.push(r));
    c.subscribeShareApprovalRequest((r) => two.push(r));
    s1.dispose();
    ipc.emit("share.approvalRequest", req());
    expect(one).toEqual([]);
    expect(two).toHaveLength(1);
  });

  test("MockClient emits to its subscribers and answers from its fixture", async () => {
    const m = new MockClient({ shareApprovalRespond: { matched: false } });
    const seen: unknown[] = [];
    const sub = m.subscribeShareApprovalRequest((r) => {
      seen.push(r);
      sub.dispose(); // disposing mid-emit must not skip the next handler
    });
    m.subscribeShareApprovalRequest((r) => seen.push(r));
    const r = {
      requestId: "q",
      sessionId: "s",
      kind: "transcript",
      preview: null,
      redactionSet: [],
      sink: "file",
      destination: null,
    };
    m.emitShareApprovalRequest(r);
    m.emitShareApprovalRequest(r);
    expect(seen).toHaveLength(3);
    expect(await m.shareApprovalRespond({ requestId: "q", approved: true })).toEqual({
      matched: false,
    });
    expect(await new MockClient().shareApprovalRespond({ requestId: "q", approved: true })).toEqual(
      {
        matched: true,
      },
    );
  });

  test("MockClient delivers to the subscribers present when the request was emitted", () => {
    const m = new MockClient();
    const late: unknown[] = [];
    const sub = m.subscribeShareApprovalRequest(() => {
      sub.dispose();
      m.subscribeShareApprovalRequest((r) => late.push(r));
    });
    const r = {
      requestId: "q",
      sessionId: "s",
      kind: "transcript",
      preview: null,
      redactionSet: [],
      sink: "file",
      destination: null,
    };
    m.emitShareApprovalRequest(r);
    expect(late).toEqual([]);
    m.emitShareApprovalRequest(r);
    expect(late).toEqual([r]);
  });
});
