// Guards for the egress ledger.

import { describe, expect, test } from "bun:test";
import { EGRESS_COVERAGE_CLASSES, NO_EGRESS_COVERAGE } from "../src/egress.ts";
import {
  validateEgressHead,
  validateEgressList,
  validateEgressProveWindow,
  validateEgressVerify,
} from "../src/validate.ts";
import { ROW } from "./_validate-wire.ts";

/** What a gateway from 12.27.0 on reports, in the order it hashes them. */
const GATEWAY_COVERAGE = {
  browser: "per-run",
  chatops: "per-call",
  clip_fetch: "per-call",
  credential: "per-call",
  http: "per-call",
  iac_cost: "per-run",
  mcp: "per-call",
  model: "per-call",
  peer: "none",
  registry: "per-call",
  session: "none",
  share: "per-call",
  sync: "per-run",
  task: "per-call",
  tool: "per-call",
} as const;

const proofOf = (completeness: unknown) =>
  validateEgressProveWindow("m", { rows: [], completeness, verify: { ok: true, verifiedRows: 0 } });

describe("egress coverage classes", () => {
  test("the classes are the gateway's, in its order", () => {
    expect([...EGRESS_COVERAGE_CLASSES]).toEqual(Object.keys(GATEWAY_COVERAGE) as never[]);
  });

  test("every class a gateway reports is kept", () => {
    const { coverage } = proofOf({
      coverage: GATEWAY_COVERAGE,
      outboundEgressEvents: 0,
      indeterminate: false,
    }).completeness;
    expect(coverage).toEqual(GATEWAY_COVERAGE);
  });

  test("a class that an older gateway does not report reads as not observed", () => {
    const { share: _, ...older } = GATEWAY_COVERAGE;
    const { coverage } = proofOf({
      coverage: older,
      outboundEgressEvents: 0,
      indeterminate: false,
    }).completeness;
    expect(coverage).toEqual({ ...GATEWAY_COVERAGE, share: "none" });
  });

  test("NO_EGRESS_COVERAGE claims no class", () => {
    expect(Object.keys(NO_EGRESS_COVERAGE)).toEqual([...EGRESS_COVERAGE_CLASSES]);
    expect(new Set(Object.values(NO_EGRESS_COVERAGE))).toEqual(new Set(["none"]));
  });
});

describe("validate — happy paths", () => {
  test("validateEgressHead / List / Verify accept valid shapes", () => {
    expect(validateEgressHead("m", { head: "h", count: 2 })).toEqual({ head: "h", count: 2 });
    expect(validateEgressList("m", { rows: [ROW] }).rows[0]).toMatchObject({ id: 1 });
    expect(
      validateEgressVerify("m", { ok: false, verifiedRows: 3, brokenAt: 2, reason: "x" }),
    ).toEqual({ ok: false, verifiedRows: 3, brokenAt: 2, reason: "x" });
  });

  test("validateEgressProveWindow accepts rows/completeness/verify and optional receipt", () => {
    const out = validateEgressProveWindow("m", {
      rows: [ROW],
      completeness: {
        coverage: { task: "per-call", mcp: "per-call", http: "per-call", sync: "per-run" },
        outboundEgressEvents: 0,
        indeterminate: false,
      },
      verify: { ok: true, verifiedRows: 1 },
      receipt: { sigB64: "s", pubkeyB64: "p", digest: "d" },
    });
    expect(out.receipt).toEqual({ sigB64: "s", pubkeyB64: "p", digest: "d" });
    expect(out.completeness.outboundEgressEvents).toBe(0);
    expect(out.completeness.indeterminate).toBe(false);
    // Classes the gateway sent are preserved; those it omitted fill in as
    // "none" rather than going missing from the record.
    expect(out.completeness.coverage).toEqual({
      ...NO_EGRESS_COVERAGE,
      http: "per-call",
      mcp: "per-call",
      sync: "per-run",
      task: "per-call",
    });
  });

  test("completeness defaults DOWN when coverage is absent or malformed", () => {
    // Absent entirely — an older gateway. Claim nothing rather than throw: the
    // 0.15.x habit of throwing on an unexpected shape is the whole reason this
    // field needed a major in the first place.
    const absent = validateEgressProveWindow("m", {
      rows: [],
      completeness: { outboundEgressEvents: 0 },
      verify: { ok: true, verifiedRows: 0 },
    });
    expect(absent.completeness.coverage).toEqual(NO_EGRESS_COVERAGE);
    // Missing `indeterminate` reads as TRUE — "we cannot vouch for this" must
    // never degrade into "nothing left the machine".
    expect(absent.completeness.indeterminate).toBe(true);

    const malformed = validateEgressProveWindow("m", {
      rows: [],
      completeness: { coverage: "everything", outboundEgressEvents: 0, indeterminate: false },
      verify: { ok: true, verifiedRows: 0 },
    });
    expect(malformed.completeness.coverage).toEqual(NO_EGRESS_COVERAGE);
  });

  test("an unrecognised granularity reads as none, and an unknown class is ignored", () => {
    const out = validateEgressProveWindow("m", {
      rows: [],
      completeness: {
        // `per-item` is not a granularity this client knows; understating it as
        // "none" is the safe direction. `telepathy` is a class from some future
        // gateway and must not break the classes this client does understand.
        coverage: { task: "per-call", sync: "per-item", telepathy: "per-call" },
        outboundEgressEvents: 2,
        indeterminate: false,
      },
      verify: { ok: true, verifiedRows: 0 },
    });
    expect(out.completeness.coverage.task).toBe("per-call");
    expect(out.completeness.coverage.sync).toBe("none");
    expect(out.completeness.coverage).not.toHaveProperty("telepathy");
  });

  test("egress row accepts null sourceId", () => {
    const out = validateEgressList("m", { rows: [{ ...ROW, sourceId: null }] });
    expect(out.rows[0]?.sourceId).toBeNull();
  });
});

describe("validate — rejections throw IpcResponseError", () => {
  test("prove-window still rejects a missing outboundEgressEvents", () => {
    // The one field in `completeness` that is still hard-required. It is a count,
    // not a claim about coverage — absent, there is nothing to default DOWN to,
    // and inventing a 0 would fabricate the exact "nothing left the machine"
    // answer the whole type exists to avoid asserting without evidence.
    expect(() =>
      validateEgressProveWindow("m", {
        rows: [],
        completeness: { coverage: { task: "per-call" }, indeterminate: false },
        verify: { ok: true, verifiedRows: 0 },
      }),
    ).toThrow(/outboundEgressEvents/);
  });

  test("prove-window rejects a non-object completeness", () => {
    expect(() =>
      validateEgressProveWindow("m", {
        rows: [],
        completeness: "authorized-actions",
        verify: { ok: true, verifiedRows: 0 },
      }),
    ).toThrow();
  });

  test("egress row with a non-string/non-null sourceId", () => {
    expect(() => validateEgressList("m", { rows: [{ ...ROW, sourceId: 7 }] })).toThrow(
      /"sourceId" must be a string or null/,
    );
  });
});
