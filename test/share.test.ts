import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import {
  shareCallOptions,
  shareCreateWireParams,
  shareSourceWireParams,
  validateShareApprovalRespond,
  validateShareCreate,
  validateShareGet,
  validateShareInbox,
  validateShareList,
  validateSharePrune,
  validateSharePubkey,
  validateShareReplay,
  validateShareVerify,
} from "../src/share.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type R = Record<string, unknown>;

// Synthetic replies in the shapes `share-rpc.ts` returns (`share/share-store.ts`, `share-inbox-store.ts`,
// `share-format.ts`, `verify-share.ts`, `recipe-runner.ts`).
const rec = (over: R = {}): R => ({
  id: 1,
  contentHash: "h1",
  kind: "transcript",
  sessionId: "s1",
  createdAt: 1,
  expiresAt: null,
  redactionSet: ["email"],
  provenance: { any: "thing" },
  bodyJson: "{}",
  sigJson: "{}",
  sink: "file",
  ...over,
});

const body = (over: R = {}): R => ({
  kind: "transcript",
  sessionId: "s1",
  createdAt: 1,
  expiresAt: 2,
  redactionSet: [],
  origin: { label: "host", pubkey: "pk" },
  ...over,
});

const file = (over: R = {}): R => ({
  format: "nimbus-share/v1",
  contentHash: "h1",
  body: body(),
  sig: { alg: "ed25519", pubkey: "pk", signature: "sg" },
  forwarding: { hops: 1, chain: [{ gatewayLabel: "g", pubkey: "pk2", sig: "s2" }] },
  ...over,
});

const row = (over: R = {}): R => ({
  id: 3,
  recipientPubkey: "@self",
  contentHash: "h1",
  direction: "received",
  share: file(),
  originLabel: "host",
  hops: 1,
  receivedAt: 5,
  status: "viewable",
  ...over,
});

const verify = (over: R = {}): R => ({
  ok: true,
  signatureValid: true,
  contentHashValid: true,
  expired: false,
  errors: [],
  ...over,
});

const step = (over: R = {}): R => ({
  stepId: "1",
  tool: "github_list",
  service: "github",
  status: "match",
  originalStatus: "ok",
  ...over,
});

const summary = (over: R = {}): R => ({
  total: 1,
  match: 1,
  diverged: 0,
  missingConnector: 0,
  skippedNonRead: 0,
  skippedInvalidParams: 0,
  error: 0,
  capped: 0,
  ...over,
});

const replay = (over: R = {}, reportOver: R = {}): R => ({
  verify: verify(),
  report: { sourceSessionId: "s1", steps: [step()], summary: summary(), ...reportOver },
  ...over,
});

const missing = (o: R, k: string): R => {
  const { [k]: _gone, ...rest } = o;
  return rest;
};

const throws = (f: () => unknown): void => {
  expect(f).toThrow(IpcResponseError);
};

describe("validateShareCreate", () => {
  test("ok with and without delivered, rejected; unknown keys kept", () => {
    expect(validateShareCreate("share.create", { status: "ok", contentHash: "h", x: 1 })).toEqual({
      status: "ok",
      contentHash: "h",
      x: 1,
    } as never);
    const peer = validateShareCreate("share.create", {
      status: "ok",
      contentHash: "h",
      delivered: false,
    });
    expect(peer).toEqual({ status: "ok", contentHash: "h", delivered: false });
    const file1 = validateShareCreate("share.create", { status: "ok", contentHash: "h" });
    expect("delivered" in file1).toBe(false);
    expect(validateShareCreate("share.create", { status: "rejected" })).toEqual({
      status: "rejected",
    });
  });

  test("rejects an unknown status, a missing contentHash and a mistyped delivered", () => {
    throws(() => validateShareCreate("share.create", { status: "later" }));
    throws(() => validateShareCreate("share.create", {}));
    throws(() => validateShareCreate("share.create", { status: "ok" }));
    throws(() => validateShareCreate("share.create", { status: "ok", contentHash: 1 }));
    throws(() =>
      validateShareCreate("share.create", { status: "ok", contentHash: "h", delivered: "y" }),
    );
    throws(() => validateShareCreate("share.create", null));
  });
});

describe("validateShareList / validateShareGet", () => {
  test("accepts records, keeps unknown keys and opaque provenance, null fields", () => {
    const out = validateShareList("share.list", {
      shares: [rec({ y: 2, sessionId: null, expiresAt: 9, kind: "later", sink: "peer" })],
      more: 1,
    });
    expect((out as R)["more"]).toBe(1);
    expect((out.shares[0] as R)["y"]).toBe(2);
    expect(out.shares[0]?.sessionId).toBeNull();
    expect(out.shares[0]?.kind).toBe("later");
    expect(validateShareList("share.list", { shares: [rec()] }).shares[0]?.provenance).toEqual({
      any: "thing",
    });
    expect(validateShareGet("share.get", { share: null }).share).toBeNull();
    expect(validateShareGet("share.get", { share: rec() }).share?.contentHash).toBe("h1");
  });

  test("rejects each missing and each mistyped record field, and bad wrappers", () => {
    for (const k of Object.keys(rec()).filter((k) => k !== "provenance")) {
      throws(() => validateShareGet("share.get", { share: missing(rec(), k) }));
    }
    for (const [k, v] of [
      ["id", "1"],
      ["contentHash", 1],
      ["kind", 1],
      ["sessionId", 1],
      ["createdAt", "1"],
      ["expiresAt", "x"],
      ["redactionSet", [1]],
      ["bodyJson", {}],
      ["sigJson", null],
      ["sink", 1],
    ] as const) {
      throws(() => validateShareList("share.list", { shares: [rec({ [k]: v })] }));
    }
    for (const bad of [null, {}, { shares: {} }])
      throws(() => validateShareList("share.list", bad));
    for (const bad of [null, {}, { share: [] }]) throws(() => validateShareGet("share.get", bad));
  });
});

describe("validateShareInbox", () => {
  test("accepts rows with a full share file, optional body parts, unknown keys", () => {
    const out = validateShareInbox("share.inbox", {
      inbox: [
        row({
          z: 1,
          direction: "later",
          share: file({
            body: body({
              turns: [{ role: "user", text: "hi", timestamp: 1 }],
              toolCalls: [{ toolId: "t", service: "s", params: { a: 1 }, status: "ok" }],
              recipe: { steps: [] },
            }),
          }),
        }),
        row(),
      ],
    });
    expect((out.inbox[0] as R)["z"]).toBe(1);
    expect(out.inbox[0]?.direction).toBe("later");
    expect(out.inbox[0]?.share.body.turns?.[0]?.text).toBe("hi");
    expect(out.inbox[0]?.share.body.toolCalls?.[0]?.params).toEqual({ a: 1 });
    expect(out.inbox[0]?.share.body.recipe).toEqual({ steps: [] });
    expect(Object.keys(out.inbox[1]?.share.body ?? {})).not.toContain("turns");
    expect(Object.keys(out.inbox[1]?.share.body ?? {})).not.toContain("toolCalls");
    expect(out.inbox[1]?.share.forwarding.chain[0]?.gatewayLabel).toBe("g");
  });

  test("a mixed inbox: valid rows in inbox, failing ones in invalid with id, error and raw", () => {
    const badRow = row({ id: 7, share: file({ format: 1 }) });
    const out = validateShareInbox("share.inbox", {
      inbox: [row(), badRow, "junk", row({ id: "x", hops: "1" }), row({ id: 4 })],
      extra: 1,
    });
    expect(out.inbox.map((r) => r.id)).toEqual([3, 4]);
    expect(out.invalid).toHaveLength(3);
    expect(out.invalid[0]?.id).toBe(7);
    expect(out.invalid[0]?.raw).toBe(badRow);
    expect(out.invalid[0]?.error).toContain("format");
    expect(out.invalid[1]).toMatchObject({ id: null, raw: "junk" });
    expect(out.invalid[2]?.id).toBeNull();
    expect((out as R)["extra"]).toBe(1);
    expect(validateShareInbox("share.inbox", { inbox: [] })).toEqual({ inbox: [], invalid: [] });
  });

  test("a failing row's non-finite id is reported as null", () => {
    const out = validateShareInbox("share.inbox", {
      inbox: [row({ id: Number.POSITIVE_INFINITY, hops: "1" }), row({ id: Number.NaN, hops: "1" })],
    });
    expect(out.invalid.map((i) => i.id)).toEqual([null, null]);
  });

  test("an error that is not a validation failure is rethrown, not filed under invalid", () => {
    const boom = new TypeError("boom");
    const hostile = {
      get id(): never {
        throw boom;
      },
    };
    expect(() => validateShareInbox("share.inbox", { inbox: [hostile] })).toThrow(boom);
  });

  test("the envelope stays strict", () => {
    for (const bad of [null, [], {}, { inbox: {} }, { inbox: null }]) {
      throws(() => validateShareInbox("share.inbox", bad));
    }
  });

  test("each missing and mistyped row, file, body, sig and hop field lands in invalid", () => {
    const bad = (over: R): void => {
      const out = validateShareInbox("share.inbox", { inbox: [row(over)] });
      expect(out.inbox).toEqual([]);
      expect(out.invalid).toHaveLength(1);
    };
    for (const k of Object.keys(row())) {
      const out = validateShareInbox("share.inbox", { inbox: [missing(row(), k)] });
      expect(out.invalid).toHaveLength(1);
    }
    for (const [k, v] of [
      ["id", "3"],
      ["recipientPubkey", 1],
      ["contentHash", 1],
      ["direction", 1],
      ["originLabel", null],
      ["hops", "1"],
      ["receivedAt", "5"],
      ["status", 1],
    ] as const) {
      bad({ [k]: v });
    }
    for (const k of Object.keys(file())) bad({ share: missing(file(), k) });
    for (const k of Object.keys(body())) bad({ share: file({ body: missing(body(), k) }) });
    for (const [k, v] of [
      ["kind", 1],
      ["sessionId", 1],
      ["createdAt", "1"],
      ["expiresAt", "2"],
      ["redactionSet", "x"],
      ["origin", { label: "a" }],
      ["turns", {}],
      ["turns", [{ role: "user", text: 1, timestamp: 1 }]],
      ["toolCalls", [{ toolId: "t", service: "s", status: 1 }]],
    ] as const) {
      bad({ share: file({ body: body({ [k]: v }) }) });
    }
    bad({ share: file({ format: 1 }) });
    bad({ share: file({ sig: { alg: "ed25519", pubkey: "pk" } }) });
    bad({ share: file({ forwarding: { hops: "1", chain: [] } }) });
    bad({ share: file({ forwarding: { hops: 1, chain: [{ gatewayLabel: "g", pubkey: "p" }] } }) });
  });
});

describe("validateShareVerify", () => {
  test("accepts a report, optional origin and forwarding absent or validated, unknown keys", () => {
    const plain = validateShareVerify("share.verify", verify({ x: 1 }));
    expect((plain as R)["x"]).toBe(1);
    expect("origin" in plain).toBe(false);
    expect("forwarding" in plain).toBe(false);
    const full = validateShareVerify(
      "share.verify",
      verify({
        ok: false,
        errors: ["bad sig"],
        origin: { label: "host", pubkey: "pk" },
        forwarding: { hops: 2, chainValid: false, hopsValid: 1 },
      }),
    );
    expect(full.origin).toEqual({ label: "host", pubkey: "pk" });
    expect(full.forwarding?.hopsValid).toBe(1);
  });

  test("rejects each missing and mistyped field", () => {
    for (const k of Object.keys(verify())) {
      throws(() => validateShareVerify("share.verify", missing(verify(), k)));
    }
    for (const [k, v] of [
      ["ok", "y"],
      ["signatureValid", 1],
      ["contentHashValid", null],
      ["expired", "n"],
      ["errors", [1]],
      ["origin", null],
      ["origin", { label: "a", pubkey: 1 }],
      ["forwarding", { hops: 1, chainValid: "y", hopsValid: 0 }],
      ["forwarding", { hops: 1, chainValid: true }],
    ] as const) {
      throws(() => validateShareVerify("share.verify", verify({ [k]: v })));
    }
  });
});

describe("validateShareReplay", () => {
  test("accepts a report, an unknown step status, an optional detail; keeps unknown keys", () => {
    const out = validateShareReplay(
      "share.replay",
      replay(
        { x: 1 },
        { y: 2, steps: [step({ status: "later" }), step({ status: "error", detail: "boom" })] },
      ),
    );
    expect((out as R)["x"]).toBe(1);
    expect((out.report as R)["y"]).toBe(2);
    expect(out.report.steps[0]?.status).toBe("later");
    expect("detail" in (out.report.steps[0] as R)).toBe(false);
    expect(out.report.steps[1]?.detail).toBe("boom");
    expect(out.report.summary.capped).toBe(0);
  });

  test("rejects each missing and mistyped field at each level", () => {
    throws(() => validateShareReplay("share.replay", missing(replay(), "verify")));
    throws(() => validateShareReplay("share.replay", missing(replay(), "report")));
    throws(() => validateShareReplay("share.replay", replay({ verify: verify({ ok: 1 }) })));
    for (const odd of [1, null, {}]) {
      expect(
        validateShareReplay("share.replay", replay({}, { sourceSessionId: odd })).report
          .sourceSessionId,
      ).toBeNull();
    }
    expect(
      validateShareReplay("share.replay", replay({}, { sourceSessionId: undefined })).report
        .sourceSessionId,
    ).toBeNull();
    expect(validateShareReplay("share.replay", replay()).report.sourceSessionId).toBe("s1");
    throws(() => validateShareReplay("share.replay", replay({}, { steps: {} })));
    throws(() => validateShareReplay("share.replay", replay({}, { summary: null })));
    for (const k of Object.keys(step())) {
      throws(() =>
        validateShareReplay("share.replay", replay({}, { steps: [missing(step(), k)] })),
      );
    }
    for (const [k, v] of [
      ["stepId", 1],
      ["tool", 1],
      ["service", null],
      ["status", 1],
      ["originalStatus", 1],
      ["detail", 1],
    ] as const) {
      throws(() => validateShareReplay("share.replay", replay({}, { steps: [step({ [k]: v })] })));
    }
    for (const k of Object.keys(summary())) {
      throws(() =>
        validateShareReplay("share.replay", replay({}, { summary: missing(summary(), k) })),
      );
      throws(() =>
        validateShareReplay("share.replay", replay({}, { summary: summary({ [k]: "1" }) })),
      );
    }
  });
});

describe("validateSharePubkey / validateSharePrune", () => {
  test("accept, keep unknown keys, reject missing or mistyped", () => {
    expect(validateSharePubkey("share.pubkey", { pubkey: "pk", x: 1 })).toEqual({
      pubkey: "pk",
      x: 1,
    } as never);
    expect(validateSharePrune("share.prune", { removed: 2 }).removed).toBe(2);
    for (const bad of [null, {}, { pubkey: 1 }]) throws(() => validateSharePubkey("p", bad));
    for (const bad of [null, {}, { removed: "2" }]) throws(() => validateSharePrune("p", bad));
  });
});

describe("wire params", () => {
  test("create omits absent fields and passes the sink through", () => {
    expect(shareCreateWireParams({ sessionId: "s" })).toEqual({ sessionId: "s" });
    expect(
      shareCreateWireParams({
        sessionId: "s",
        kind: "recipe",
        sink: { type: "peer", peerId: "p1" },
        expiresMs: 60_000,
        redact: ["secret"],
      }),
    ).toEqual({
      sessionId: "s",
      kind: "recipe",
      sink: { type: "peer", peerId: "p1" },
      expiresMs: 60_000,
      redact: ["secret"],
    });
  });

  test("verify/replay send only the given source and the flag when set", () => {
    expect(shareSourceWireParams({ input: "https://x/s.json" })).toEqual({
      input: "https://x/s.json",
    });
    expect(shareSourceWireParams({ bytesB64: "AA==", allowUnsigned: false })).toEqual({
      bytesB64: "AA==",
      allowUnsigned: false,
    });
    expect(shareCallOptions({})).toBeUndefined();
    expect(shareCallOptions({ timeoutMs: 0 })).toEqual({ timeoutMs: 0 });
  });
});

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
