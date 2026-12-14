import { describe, expect, test } from "bun:test";

import { validateIacDriftLatest } from "../src/iac.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `iac-drift-rpc.ts` / `drift-findings.ts` return.
type R = Record<string, unknown>;

const finding = (over: R = {}): R => ({
  workdir: "infra/prod",
  checkedAt: 1000,
  startedBy: "schedule",
  status: "drift",
  driftCount: 2,
  plannedChanges: 1,
  lines: ["~ aws_s3_bucket.logs: tags"],
  ...over,
});

const M = "iac.driftLatest";
const bad = (f: R): void => {
  expect(() => validateIacDriftLatest(M, { findings: [f] })).toThrow(IpcResponseError);
};

describe("validateIacDriftLatest", () => {
  test("accepts findings, keeps unknown keys, and leaves absent optionals absent", () => {
    const out = validateIacDriftLatest(M, { findings: [finding({ future: 1 })], extra: 2 });
    expect((out as R)["extra"]).toBe(2);
    expect((out.findings[0] as unknown as R)["future"]).toBe(1);
    expect("reason" in (out.findings[0] ?? {})).toBe(false);
    expect("observedDriftCount" in (out.findings[0] ?? {})).toBe(false);
    expect(validateIacDriftLatest(M, { findings: [] })).toEqual({ findings: [] });
  });

  test("accepts a failed finding with its reason, and unknown enum members", () => {
    const out = validateIacDriftLatest(M, {
      findings: [
        finding({
          status: "failed",
          driftCount: null,
          plannedChanges: null,
          lines: [],
          reason: "drift: terraform's drift report could not be read",
          observedDriftCount: 3,
        }),
        finding({ status: "novel", startedBy: "someone_else" }),
      ],
    });
    expect(out.findings[0]?.reason).toContain("drift report");
    expect(out.findings[0]?.observedDriftCount).toBe(3);
    expect(out.findings[0]?.driftCount).toBeNull();
    expect(out.findings[1]?.status).toBe("novel");
    expect(out.findings[1]?.startedBy).toBe("someone_else");
  });

  test("rejects a malformed envelope", () => {
    expect(() => validateIacDriftLatest(M, undefined)).toThrow(IpcResponseError);
    expect(() => validateIacDriftLatest(M, {})).toThrow(IpcResponseError);
    expect(() => validateIacDriftLatest(M, { findings: [1] })).toThrow(IpcResponseError);
  });

  test("rejects each missing or mistyped required field", () => {
    for (const k of Object.keys(finding())) {
      const f = finding();
      delete f[k];
      bad(f);
    }
    const mistyped: R = {
      workdir: 1,
      checkedAt: "1",
      startedBy: 1,
      status: 1,
      driftCount: "2",
      plannedChanges: "1",
      lines: [1],
    };
    for (const [k, v] of Object.entries(mistyped)) bad(finding({ [k]: v }));
  });

  test("rejects a mistyped optional, null included", () => {
    bad(finding({ reason: 1 }));
    bad(finding({ reason: null }));
    bad(finding({ observedDriftCount: "3" }));
    bad(finding({ observedDriftCount: null }));
  });
});

describe("iacDriftLatest", () => {
  test("calls iac.driftLatest with no params and validates the reply", async () => {
    const ipc = new FakeIpc([{ findings: [finding()] }]);
    const out = await makeClient(ipc).iacDriftLatest();
    expect(ipc.calls[0]).toEqual({ method: "iac.driftLatest", params: undefined });
    expect(out.findings[0]?.workdir).toBe("infra/prod");
  });

  test("a malformed reply throws IpcResponseError", async () => {
    const c = makeClient(new FakeIpc([{ findings: "x" }]));
    await expect(c.iacDriftLatest()).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient iac", () => {
  test("a fixture is returned as given", async () => {
    const r = validateIacDriftLatest("t", { findings: [finding()] });
    expect(await new MockClient({ iacDriftLatest: r }).iacDriftLatest()).toBe(r);
  });
});
