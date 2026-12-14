import { describe, expect, test } from "bun:test";
import type { ExpertBrief } from "@nimbus-dev/sdk";

import { AgentBriefError, AgentTimeoutError } from "../src/agents.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

/**
 * Covers the untested correlator behind the eighteen `agentsX` brief methods:
 * `subscribeAgentBrief` (dual-notification register/dispose) and the private
 * `runAgent` (buffering, session-id filtering, error/timeout cleanup). All
 * reached through the public surface, per the review that flagged the gap.
 */

function expertFindings(topicOrFile = "x"): ExpertBrief {
  return {
    agentVersion: 1,
    generatedAt: 1,
    latencyMs: 1,
    gaps: [],
    kind: "expert",
    query: { topicOrFile },
    ranked: [],
  };
}

describe("subscribeAgentBrief", () => {
  test("registers both notifications and dispose() removes both", () => {
    const ipc = new FakeIpc();
    const sub = makeClient(ipc).subscribeAgentBrief("expert", () => {});

    expect(ipc.notifHandlers.get("expert.briefReady")).toHaveLength(1);
    expect(ipc.notifHandlers.get("expert.briefError")).toHaveLength(1);

    sub.dispose();

    expect(ipc.notifHandlers.get("expert.briefReady")).toHaveLength(0);
    expect(ipc.notifHandlers.get("expert.briefError")).toHaveLength(0);
  });

  test("drops malformed brief payloads instead of handing them to the handler", () => {
    const ipc = new FakeIpc();
    const seen: unknown[] = [];
    makeClient(ipc).subscribeAgentBrief("expert", (ev) => seen.push(ev));

    // A notification has no caller to reject to: each of these must be inert,
    // not delivered and not thrown into the transport's dispatch loop.
    for (const bad of [null, "index empty", [], { sessionId: 7, error: "x" }, { sessionId: "s" }]) {
      expect(() => ipc.emit("expert.briefError", bad)).not.toThrow();
    }
    for (const bad of [
      null,
      [{ sessionId: "s" }],
      { sessionId: 7, brief: "# b", findings: expertFindings() },
      { sessionId: "s", brief: 7, findings: expertFindings() },
    ]) {
      expect(() => ipc.emit("expert.briefReady", bad)).not.toThrow();
    }
    expect(seen).toEqual([]);

    // Still subscribed: a well-formed payload after the junk is delivered as-is.
    ipc.emit("expert.briefError", { sessionId: "s", error: "index empty" });
    expect(seen).toEqual([{ ok: false, sessionId: "s", error: "index empty" }]);
  });
});

describe("runAgent (via the public agentsX methods)", () => {
  test("a briefReady notification that arrives before the RPC resolves is still delivered", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_1" }]);
    const client = makeClient(ipc);

    // Do NOT await yet: emit the notification synchronously so it lands
    // before `sessionId` is known to the correlator (the buffering path).
    const pending = client.agentsExpert({ topicOrFile: "x" });
    ipc.emit("expert.briefReady", {
      sessionId: "expert_1",
      brief: "# hi",
      findings: expertFindings(),
    });

    const result = await pending;
    expect(result).toEqual(expertFindings());
  });

  test("two concurrent runs of the same agent do not cross results", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_A" }, { sessionId: "expert_B" }]);
    const client = makeClient(ipc);

    const runA = client.agentsExpert({ topicOrFile: "a" });
    const runB = client.agentsExpert({ topicOrFile: "b" });

    // Flush microtasks so both RPCs resolve and each correlator's sessionId
    // is known before we emit — otherwise both events would land in the
    // pre-sessionId buffer rather than exercising the live per-session
    // filter this test targets.
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Emit out of order (B's event before A's) so result ordering alone
    // cannot make the assertions pass.
    ipc.emit("expert.briefReady", {
      sessionId: "expert_B",
      brief: "# b",
      findings: expertFindings("b"),
    });
    ipc.emit("expert.briefReady", {
      sessionId: "expert_A",
      brief: "# a",
      findings: expertFindings("a"),
    });

    const [resultA, resultB] = await Promise.all([runA, runB]);
    expect(resultA).toEqual(expertFindings("a"));
    expect(resultB).toEqual(expertFindings("b"));
  });

  test("a briefError notification rejects with AgentBriefError carrying the gateway message", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_err" }]);
    const client = makeClient(ipc);

    const pending = client.agentsExpert({ topicOrFile: "x" });
    ipc.emit("expert.briefError", { sessionId: "expert_err", error: "index empty" });

    await expect(pending).rejects.toBeInstanceOf(AgentBriefError);
    await expect(pending).rejects.toThrow(/index empty/);
  });

  test("a timeout rejects with AgentTimeoutError and disposes the subscription", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_slow" }]);
    const client = makeClient(ipc);

    const pending = client.agentsExpert({ topicOrFile: "x" }, { timeoutMs: 25 });

    await expect(pending).rejects.toBeInstanceOf(AgentTimeoutError);
    await expect(pending).rejects.toThrow("agents.expert did not report within 25ms (expert_slow)");

    // The dispose-on-timeout path must have run: no leaked handlers.
    expect(ipc.notifHandlers.get("expert.briefReady")).toHaveLength(0);
    expect(ipc.notifHandlers.get("expert.briefError")).toHaveLength(0);
  });
});

describe("runAgent and the connection going away", () => {
  const settled = async (p: Promise<unknown>): Promise<unknown> => {
    const r = await Promise.race([
      p.then(
        () => "resolved",
        (e: unknown) => e,
      ),
      new Promise((resolve) => {
        setTimeout(() => resolve("still-pending"), 50);
      }),
    ]);
    return r;
  };

  test("an unexpected close fails a timeoutMs: 0 brief wait and cleans up", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_drop" }]);
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 0 });
    pending.catch(() => undefined);
    await new Promise((r) => setTimeout(r, 0));
    const err = new Error("socket closed");
    ipc.emitClose(err);
    expect(await settled(pending)).toBe(err);
    expect(ipc.closeHandlers.size).toBe(0);
    expect(ipc.notifHandlers.get("expert.briefReady")).toHaveLength(0);
  });

  test("close() fails a brief wait in flight", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_close" }]);
    const client = makeClient(ipc);
    const pending = client.agentsExpert({ topicOrFile: "x" }, { timeoutMs: 0 });
    pending.catch(() => undefined);
    await new Promise((r) => setTimeout(r, 0));
    await client.close();
    const r = await settled(pending);
    expect(r).toBeInstanceOf(Error);
    expect((r as Error).message).toBe("IPC disconnected");
    expect(ipc.closeHandlers.size).toBe(0);
  });

  test("a delivered brief leaves no close handler behind", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_ok" }]);
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 0 });
    await new Promise((r) => setTimeout(r, 0));
    ipc.emit("expert.briefReady", {
      sessionId: "expert_ok",
      brief: "# b",
      findings: expertFindings(),
    });
    expect(await pending).toEqual(expertFindings());
    expect(ipc.closeHandlers.size).toBe(0);
  });
});

describe("runAgent timeoutMs budget", () => {
  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });

  /** Settles to a label, or "still-pending" after `ms`. */
  async function stateAfter(p: Promise<unknown>, ms: number): Promise<string> {
    const settled = p.then(
      () => "resolved",
      (e: unknown) => (e instanceof AgentTimeoutError ? "AgentTimeoutError" : "other-error"),
    );
    return await Promise.race([settled, sleep(ms).then(() => "still-pending")]);
  }

  // `0`, a non-finite value and one past setTimeout's ceiling must neither time out at once
  // (setTimeout treats NaN, Infinity and anything above 2^31 − 1 as about 1 ms) nor at all.
  for (const t of [Number.POSITIVE_INFINITY, Number.NaN, 3e9, Number.MAX_SAFE_INTEGER, 0]) {
    test(`timeoutMs: ${t} waits for the brief rather than timing out at once`, async () => {
      const ipc = new FakeIpc([{ sessionId: "expert_t" }]);
      const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: t });
      expect(await stateAfter(pending, 60)).toBe("still-pending");
      ipc.emit("expert.briefReady", {
        sessionId: "expert_t",
        brief: "# b",
        findings: expertFindings(),
      });
      expect(await pending).toEqual(expertFindings());
      // The ack gets the caller's value; the transport reads it through the same helper.
      expect(ipc.calls[0]?.opts).toEqual({ timeoutMs: t });
    });
  }

  test("an explicit timeoutMs bounds the acknowledgement call too", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_1" }]);
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 5_000 });
    await sleep(0);
    ipc.emit("expert.briefReady", {
      sessionId: "expert_1",
      brief: "# b",
      findings: expertFindings(),
    });
    await pending;
    expect(ipc.calls).toEqual([
      { method: "agents.expert", params: { topicOrFile: "x" }, opts: { timeoutMs: 5_000 } },
    ]);
  });

  test("timeoutMs: 0 never throws AgentTimeoutError and disables the ack's timeout", async () => {
    const ipc = new FakeIpc([{ sessionId: "expert_0" }]);
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 0 });
    // Previously `setTimeout(…, 0)`: an immediate AgentTimeoutError.
    expect(await stateAfter(pending, 60)).toBe("still-pending");
    ipc.emit("expert.briefReady", {
      sessionId: "expert_0",
      brief: "# b",
      findings: expertFindings(),
    });
    expect(await pending).toEqual(expertFindings());
    expect(ipc.calls[0]?.opts).toEqual({ timeoutMs: 0 });
  });

  test("an ack that uses up the whole budget leaves nothing for the brief", async () => {
    const ipc = new FakeIpc();
    const release = ipc.deferMethod("agents.expert", { sessionId: "expert_late" });
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 30 });
    pending.catch(() => undefined);
    // The fake transport does not enforce the ack's timeout, so the ack can arrive past the
    // budget: the brief wait then gets nothing and fails at once.
    await sleep(60);
    release();
    expect(await stateAfter(pending, 20)).toBe("AgentTimeoutError");
    expect(ipc.notifHandlers.get("expert.briefReady")).toHaveLength(0);
  });

  test("a slow ack leaves less for the brief", async () => {
    const ipc = new FakeIpc();
    const release = ipc.deferMethod("agents.expert", { sessionId: "expert_slow_ack" });
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 300 });
    pending.catch(() => undefined);
    await sleep(200);
    release();
    // ~100 ms of budget remains; a fresh 300 ms timer for the brief would still be pending.
    expect(await stateAfter(pending, 250)).toBe("AgentTimeoutError");
  });

  test("a wall-clock jump during the ack does not spend the brief's budget", async () => {
    const ipc = new FakeIpc();
    const release = ipc.deferMethod("agents.expert", { sessionId: "expert_clock" });
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 5_000 });
    pending.catch(() => undefined);
    const realNow = Date.now;
    const jumped = realNow() + 60_000;
    Date.now = () => jumped;
    try {
      release();
      // On the wall clock 60 s have passed; the budget is measured monotonically, so the brief
      // wait is still armed.
      expect(await stateAfter(pending, 50)).toBe("still-pending");
    } finally {
      Date.now = realNow;
    }
    ipc.emit("expert.briefReady", {
      sessionId: "expert_clock",
      brief: "# b",
      findings: expertFindings(),
    });
    expect(await pending).toEqual(expertFindings());
  });

  test("a brief buffered before an over-budget ack is still delivered", async () => {
    const ipc = new FakeIpc();
    const release = ipc.deferMethod("agents.expert", { sessionId: "expert_fast" });
    const pending = makeClient(ipc).agentsExpert({ topicOrFile: "x" }, { timeoutMs: 20 });
    ipc.emit("expert.briefReady", {
      sessionId: "expert_fast",
      brief: "# b",
      findings: expertFindings(),
    });
    await sleep(40);
    release();
    expect(await pending).toEqual(expertFindings());
  });

  test("an ack timeout inside an explicit budget rejects with AgentTimeoutError", async () => {
    const ipc = new FakeIpc();
    ipc.failMethod("agents.expert", "IPC request timed out after 40ms: agents.expert");
    const err = await makeClient(ipc)
      .agentsExpert({ topicOrFile: "x" }, { timeoutMs: 40 })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AgentTimeoutError);
    expect((err as AgentTimeoutError).sessionId).toBe("");
    expect((err as Error).message).toBe("agents.expert did not report within 40ms");
    expect(ipc.notifHandlers.get("expert.briefReady")).toHaveLength(0);
    expect(ipc.notifHandlers.get("expert.briefError")).toHaveLength(0);
  });

  test("without an explicit budget, the ack's timeout stays the transport's error", async () => {
    const ipc = new FakeIpc();
    ipc.failMethod("agents.expert", "IPC request timed out after 30000ms: agents.expert");
    const err = await makeClient(ipc)
      .agentsExpert({ topicOrFile: "x" })
      .catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(AgentTimeoutError);
    expect((err as Error).message).toStartWith("IPC request timed out after");
  });

  test("an ack failure that is not a timeout is passed through unchanged", async () => {
    const ipc = new FakeIpc();
    ipc.failMethod("agents.expert", "IPC client is not connected");
    const err = await makeClient(ipc)
      .agentsExpert({ topicOrFile: "x" }, { timeoutMs: 40 })
      .catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(AgentTimeoutError);
    expect((err as Error).message).toBe("IPC client is not connected");
  });
});
