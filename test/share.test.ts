import { describe, expect, test } from "bun:test";
import {
  shareCallOptions,
  shareCreateWireParams,
  shareSourceWireParams,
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
import { body, file, type R, rec, replay, row, step, summary, verify } from "./_share-wire.ts";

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
