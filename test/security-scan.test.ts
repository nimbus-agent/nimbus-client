import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { pendingWaitsOf } from "../src/nimbus-client/core.ts";
import {
  createSecurityScan,
  SECURITY_SCAN_RUNNING,
  SecurityScanError,
  type SecurityScanProgress,
  validateSecurityScanDone,
} from "../src/security-scan.ts";
import { IpcResponseError } from "../src/validate.ts";
import { asIpc, FakeIpc, makeClient } from "./_fake-ipc.ts";
import { waitingClient, within } from "./_notification-waits.ts";
import { closeTestServers } from "./_socket-harness.ts";

// Synthetic payloads in the shape `security-rpc.ts` / `_lib/long-running.ts` emit.
type R = Record<string, unknown>;

const blame = (over: R = {}): R => ({
  commit_sha: "abc123",
  author_name: "A. Dev",
  author_email: null,
  author_time_ms: 1000,
  ...over,
});

const finding = (over: R = {}): R => ({
  item_id: "filesystem:x",
  service: "filesystem",
  type: "code_symbol",
  title: "config.ts",
  pattern_name: "aws_access_key",
  pattern_category: "api_key",
  match_redacted: "AKIA****",
  match_offset: 12,
  context_snippet: "const k = AKIA****",
  modified_at_ms: 2000,
  url: null,
  fingerprint: "fp1",
  external_id: "x",
  blame: blame(),
  ...over,
});

const done = (over: R = {}): R => ({
  jobId: "secscan_1",
  durationMs: 5,
  scanned_at_ms: 3000,
  items_scanned: 10,
  items_skipped_depth: 2,
  findings_count: 1,
  muted_count: 0,
  findings: [finding()],
  skipped_connectors: [{ service: "slack", depth: "metadata_only" }],
  ...over,
});

const M = "security.scanDone";
function without(o: R, k: string): R {
  const c = { ...o };
  delete c[k];
  return c;
}

const METHODS = ["security.scanProgress", "security.scanDone", "security.scanError"];
function expectNoHandlers(ipc: FakeIpc): void {
  for (const m of METHODS) expect(ipc.notifHandlers.get(m) ?? []).toHaveLength(0);
  expect(ipc.closeHandlers.size).toBe(0);
}

/** Whether `p` has settled, without waiting for it. */
async function settled(p: Promise<unknown>): Promise<boolean> {
  let s = false;
  p.then(
    () => {
      s = true;
    },
    () => {
      s = true;
    },
  );
  for (let i = 0; i < 10; i++) await Promise.resolve();
  return s;
}

describe("validateSecurityScanDone", () => {
  test("accepts a payload and keeps unknown keys at every level", () => {
    const out = validateSecurityScanDone(
      M,
      done({
        extra: 1,
        findings: [finding({ f: 2, blame: blame({ b: 3 }) })],
        skipped_connectors: [{ service: "slack", depth: "metadata_only", s: 4 }],
      }),
    );
    expect((out as unknown as R)["extra"]).toBe(1);
    expect((out.findings[0] as unknown as R)["f"]).toBe(2);
    expect((out.findings[0]?.blame as unknown as R | undefined)?.["b"]).toBe(3);
    expect((out.skipped_connectors[0] as unknown as R)["s"]).toBe(4);
    expect("cancelled" in out).toBe(false);
  });

  test("accepts null blame and url, and unknown enum members", () => {
    const out = validateSecurityScanDone(
      M,
      done({
        findings: [finding({ blame: null, url: "https://x", pattern_category: "novel" })],
        skipped_connectors: [{ service: "s", depth: "novel_depth" }],
      }),
    );
    expect(out.findings[0]?.blame).toBeNull();
    expect(out.findings[0]?.pattern_category).toBe("novel");
    expect(out.skipped_connectors[0]?.depth).toBe("novel_depth");
  });

  test("keeps a wire cancelled only when true, and refuses one that is not a boolean", () => {
    expect(validateSecurityScanDone(M, done({ cancelled: true })).cancelled).toBe(true);
    expect("cancelled" in validateSecurityScanDone(M, done({ cancelled: false }))).toBe(false);
    expect(() => validateSecurityScanDone(M, done({ cancelled: "yes" }))).toThrow(IpcResponseError);
  });

  test("root and a finding's line: kept when sent, absent when not, refused when mistyped", () => {
    const old = validateSecurityScanDone(M, done());
    expect("root" in old).toBe(false);
    expect("line" in (old.findings[0] ?? {})).toBe(false);
    const out = validateSecurityScanDone(
      M,
      done({ root: "/repo", findings: [finding({ line: 7 }), finding({ line: null })] }),
    );
    expect(out.root).toBe("/repo");
    expect(out.findings.map((f) => f.line)).toEqual([7, null]);
    for (const over of [{ root: 1 }, { root: null }, { findings: [finding({ line: "7" })] }]) {
      expect(() => validateSecurityScanDone(M, done(over))).toThrow(IpcResponseError);
    }
  });

  test("rejects each missing or mistyped field", () => {
    expect(() => validateSecurityScanDone(M, undefined)).toThrow(IpcResponseError);
    for (const k of Object.keys(done())) {
      expect(() => validateSecurityScanDone(M, without(done(), k))).toThrow(IpcResponseError);
    }
    expect(() => validateSecurityScanDone(M, done({ durationMs: "5" }))).toThrow(IpcResponseError);
    for (const k of Object.keys(finding())) {
      expect(() =>
        validateSecurityScanDone(M, done({ findings: [without(finding(), k)] })),
      ).toThrow(IpcResponseError);
    }
    expect(() =>
      validateSecurityScanDone(M, done({ findings: [finding({ match_offset: "1" })] })),
    ).toThrow(IpcResponseError);
    for (const k of Object.keys(blame())) {
      expect(() =>
        validateSecurityScanDone(M, done({ findings: [finding({ blame: without(blame(), k) })] })),
      ).toThrow(IpcResponseError);
    }
    expect(() =>
      validateSecurityScanDone(M, done({ skipped_connectors: [{ service: "s" }] })),
    ).toThrow(IpcResponseError);
  });
});

describe("securityScan handle", () => {
  for (const acknowledged of [true, false]) {
    test(`close rejects the scan wait with acknowledged=${String(acknowledged)}`, async () => {
      const { client, received, expectNoWaits } = await waitingClient(
        acknowledged ? { jobId: "secscan_1" } : undefined,
      );
      try {
        const start = client.securityScan();
        await within(received);
        if (acknowledged) await within(start);
        await client.close();
        await expect(within(start.then((handle) => handle.done))).rejects.toThrow(
          "IPC disconnected",
        );
        expectNoWaits();
      } finally {
        await client.close();
        await closeTestServers();
      }
    });
  }

  test("sends the params and resolves done on its own scanDone", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const client = makeClient(ipc);
    const h = await client.securityScan({ service: "github", extended: true });
    expect(pendingWaitsOf(client).size).toBe(1);
    expect(ipc.calls[0]).toEqual({
      method: "security.scan",
      params: { service: "github", extended: true },
    });
    expect(h.jobId).toBe("secscan_1");
    ipc.emit("security.scanDone", done());
    const out = await h.done;
    expect(out.items_scanned).toBe(10);
    expect("cancelled" in out).toBe(false);
    expect(pendingWaitsOf(client).size).toBe(0);
    expectNoHandlers(ipc);
  });

  test("root goes on the wire", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    await createSecurityScan(asIpc(ipc), { root: "/repo" });
    expect(JSON.parse(JSON.stringify(ipc.calls[0]?.params))).toEqual({ root: "/repo" });
  });

  test("the running token is what the gateway's refusal starts with", () => {
    expect(SECURITY_SCAN_RUNNING).toBe("ERR_SECURITY_SCAN_RUNNING");
  });

  test("no params sends neither key", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    await createSecurityScan(asIpc(ipc));
    expect(JSON.parse(JSON.stringify(ipc.calls[0]?.params))).toEqual({});
  });

  test("buffers events that arrive before the jobId, then replays only its own", async () => {
    const ipc = new FakeIpc();
    const release = ipc.deferMethod("security.scan", { jobId: "secscan_1" });
    const seen: SecurityScanProgress[] = [];
    const p = createSecurityScan(asIpc(ipc), {}, { onProgress: (e) => seen.push(e) });
    ipc.emit("security.scanProgress", { jobId: "other", scanned: 1, total: 2 });
    ipc.emit("security.scanProgress", { jobId: "secscan_1", scanned: 200, total: 400, x: 1 });
    ipc.emit("security.scanDone", done({ jobId: "other", items_scanned: 99 }));
    ipc.emit("security.scanDone", done());
    release();
    const h = await p;
    expect((await h.done).items_scanned).toBe(10);
    expect(seen as unknown[]).toEqual([{ jobId: "secscan_1", scanned: 200, total: 400, x: 1 }]);
    expectNoHandlers(ipc);
  });

  test("ignores a foreign jobId after the id is known", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    ipc.emit("security.scanDone", done({ jobId: "secscan_2" }));
    ipc.emit("security.scanError", { jobId: "secscan_2", code: -32603, message: "boom" });
    expect(await settled(h.done)).toBe(false);
    ipc.emit("security.scanDone", done());
    expect((await h.done).jobId).toBe("secscan_1");
  });

  test("progress: malformed events are dropped and a throwing callback is swallowed", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    let calls = 0;
    const h = await createSecurityScan(
      asIpc(ipc),
      {},
      {
        onProgress: () => {
          calls++;
          throw new Error("consumer bug");
        },
      },
    );
    ipc.emit("security.scanProgress", { jobId: "secscan_1", scanned: "x", total: 1 });
    ipc.emit("security.scanProgress", "nope");
    ipc.emit("security.scanProgress", { jobId: "secscan_1", scanned: 1, total: 1 });
    expect(calls).toBe(1);
    ipc.emit("security.scanDone", done());
    await h.done;
  });

  test("progress without onProgress is a no-op", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    ipc.emit("security.scanProgress", { jobId: "secscan_1", scanned: 1, total: 1 });
    ipc.emit("security.scanDone", done());
    expect((await h.done).jobId).toBe("secscan_1");
    expectNoHandlers(ipc);
  });

  test("scanError rejects with SecurityScanError carrying code, and removes every handler", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    ipc.emit("security.scanError", { jobId: "secscan_1", code: -32603, message: "disk" });
    const err = await h.done.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SecurityScanError);
    expect((err as SecurityScanError).code).toBe(-32603);
    expect((err as SecurityScanError).jobId).toBe("secscan_1");
    expect((err as SecurityScanError).message).toBe("disk");
    expectNoHandlers(ipc);
    // A later event for the same job changes nothing.
    ipc.emit("security.scanDone", done());
  });

  test("a malformed scanError or scanDone rejects with IpcResponseError", async () => {
    for (const [m, payload] of [
      ["security.scanError", { jobId: "secscan_1", code: "x", message: "m" }],
      ["security.scanDone", { jobId: "secscan_1" }],
    ] as const) {
      const ipc = new FakeIpc();
      ipc.setResponse("security.scan", { jobId: "secscan_1" });
      const h = await createSecurityScan(asIpc(ipc));
      ipc.emit(m, payload);
      await expect(h.done).rejects.toBeInstanceOf(IpcResponseError);
      expectNoHandlers(ipc);
    }
  });

  test("a close after the jobId rejects done with the transport's error", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    ipc.emitClose(new Error("socket closed"));
    await expect(h.done).rejects.toThrow("socket closed");
    expectNoHandlers(ipc);
  });

  test("a close before the reply is read, with the reply still delivered, rejects done", async () => {
    const ipc = new FakeIpc();
    const release = ipc.deferMethod("security.scan", { jobId: "secscan_1" });
    const p = createSecurityScan(asIpc(ipc));
    ipc.emitClose(new Error("gone"));
    release();
    const h = await p;
    await expect(h.done).rejects.toThrow("gone");
    expectNoHandlers(ipc);
  });

  test("a scan that finished before a close is not rejected by it", async () => {
    const ipc = new FakeIpc();
    const release = ipc.deferMethod("security.scan", { jobId: "secscan_1" });
    const p = createSecurityScan(asIpc(ipc));
    ipc.emit("security.scanDone", done());
    ipc.emitClose(new Error("gone"));
    release();
    expect((await (await p).done).items_scanned).toBe(10);
    expectNoHandlers(ipc);
  });

  test("timeoutMs reaches the wire only when given, and 0 is forwarded as is", async () => {
    for (const [timeoutMs, expected] of [
      [undefined, undefined],
      [120_000, { timeoutMs: 120_000 }],
      [0, { timeoutMs: 0 }],
    ] as const) {
      const ipc = new FakeIpc();
      ipc.setResponse("security.scan", { jobId: "secscan_1" });
      await createSecurityScan(asIpc(ipc), {}, timeoutMs === undefined ? {} : { timeoutMs });
      expect(ipc.calls[0]?.opts).toEqual(expected);
      expect("opts" in (ipc.calls[0] ?? {})).toBe(expected !== undefined);
    }
  });

  test("extended is sent only when true", async () => {
    for (const [extended, sent] of [
      [true, true],
      [false, false],
      [undefined, false],
    ] as const) {
      const ipc = new FakeIpc();
      ipc.setResponse("security.scan", { jobId: "secscan_1" });
      await createSecurityScan(asIpc(ipc), extended === undefined ? {} : { extended });
      const params = JSON.parse(JSON.stringify(ipc.calls[0]?.params)) as Record<string, unknown>;
      expect("extended" in params).toBe(sent);
      if (sent) expect(params["extended"]).toBe(true);
    }
  });

  test("a failed security.scan call rejects and removes every handler", async () => {
    const ipc = new FakeIpc();
    ipc.failMethod("security.scan", "method not found");
    await expect(createSecurityScan(asIpc(ipc))).rejects.toThrow("method not found");
    expectNoHandlers(ipc);
  });

  test("a reply without a jobId rejects with IpcResponseError and removes every handler", async () => {
    for (const reply of [{}, { jobId: 1 }, null]) {
      const ipc = new FakeIpc();
      ipc.setResponse("security.scan", reply);
      await expect(createSecurityScan(asIpc(ipc))).rejects.toBeInstanceOf(IpcResponseError);
      expectNoHandlers(ipc);
    }
  });

  test("cancel answered true marks the outcome cancelled", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    ipc.setResponse("security.scanCancel", { cancelled: true });
    const h = await createSecurityScan(asIpc(ipc));
    expect(await h.cancel()).toBe(true);
    expect(ipc.calls[1]).toEqual({ method: "security.scanCancel", params: { jobId: "secscan_1" } });
    ipc.emit("security.scanDone", done({ items_scanned: 3 }));
    const out = await h.done;
    expect(out.cancelled).toBe(true);
    expect(out.items_scanned).toBe(3);
  });

  test("cancel answered false leaves the outcome unmarked", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    ipc.setResponse("security.scanCancel", { cancelled: false });
    const h = await createSecurityScan(asIpc(ipc));
    expect(await h.cancel()).toBe(false);
    ipc.emit("security.scanDone", done());
    expect("cancelled" in (await h.done)).toBe(false);
  });

  test("scanDone before the scanCancel reply: done waits for the answer, so the mark is kept", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    const release = ipc.deferMethod("security.scanCancel", { cancelled: true });
    const c = h.cancel();
    ipc.emit("security.scanDone", done());
    expectNoHandlers(ipc);
    expect(await settled(h.done)).toBe(false);
    release();
    expect(await c).toBe(true);
    expect((await h.done).cancelled).toBe(true);
  });

  test("a gateway that says it finished wins over a cancel answered true", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    ipc.setResponse("security.scanCancel", { cancelled: true });
    const h = await createSecurityScan(asIpc(ipc));
    await h.cancel();
    ipc.emit("security.scanDone", done({ cancelled: false }));
    expect("cancelled" in (await h.done)).toBe(false);
  });

  test("a gateway that says it was cancelled needs no cancel answer", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    const release = ipc.deferMethod("security.scanCancel", { cancelled: true });
    const c = h.cancel();
    ipc.emit("security.scanDone", done({ cancelled: true }));
    expect((await h.done).cancelled).toBe(true);
    release();
    expect(await c).toBe(true);
  });

  test("scanDone before a scanCancel reply of false: done settles unmarked", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    const release = ipc.deferMethod("security.scanCancel", { cancelled: false });
    const c = h.cancel();
    ipc.emit("security.scanDone", done());
    expect(await settled(h.done)).toBe(false);
    release();
    expect(await c).toBe(false);
    expect("cancelled" in (await h.done)).toBe(false);
  });

  test("a failed or malformed cancel rejects cancel() and leaves done unmarked", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("security.scan", { jobId: "secscan_1" });
    const h = await createSecurityScan(asIpc(ipc));
    ipc.setResponse("security.scanCancel", { cancelled: "yes" });
    await expect(h.cancel()).rejects.toBeInstanceOf(IpcResponseError);
    ipc.failMethod("security.scanCancel", "closed");
    const c = h.cancel();
    ipc.emit("security.scanDone", done());
    await expect(c).rejects.toThrow("closed");
    expect("cancelled" in (await h.done)).toBe(false);
  });
});

describe("MockClient securityScan", () => {
  test("a fixture outcome is what done resolves", async () => {
    const o = validateSecurityScanDone("t", done());
    const h = await new MockClient({ securityScanOutcome: o }).securityScan();
    expect(await h.done).toBe(o);
  });

  test("the handle's jobId is the fixture outcome's, not a fixed one", async () => {
    const o = { ...validateSecurityScanDone("t", done()), jobId: "fixture-job" };
    const h = await new MockClient({ securityScanOutcome: o }).securityScan();
    expect(h.jobId).toBe("fixture-job");
    expect((await h.done).jobId).toBe("fixture-job");
  });
});
