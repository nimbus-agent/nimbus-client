import { describe, expect, test } from "bun:test";
import type { SynthesisProvenance } from "@nimbus-dev/sdk";

import { AgentBriefError, parseBriefError, parseBriefReady } from "../src/agents.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

const base = { agentVersion: 1, generatedAt: 1, latencyMs: 1, gaps: [] };
const expertFindings = { ...base, kind: "expert", query: { topicOrFile: "x" }, ranked: [] };

describe("brief payload parsing", () => {
  test("a well-formed briefReady payload narrows", () => {
    const ev = parseBriefReady("expert", {
      sessionId: "expert_1_ab",
      brief: "# hi",
      findings: expertFindings,
    });
    expect(ev?.ok).toBe(true);
    expect(ev?.sessionId).toBe("expert_1_ab");
  });

  test("findings failing the guard is rejected, not passed through", () => {
    expect(
      parseBriefReady("expert", {
        sessionId: "s",
        brief: "x",
        findings: { ...base, kind: "expert", ranked: [] },
      }),
    ).toBeNull();
  });

  test("a briefError payload narrows to the failure branch", () => {
    const ev = parseBriefError({ sessionId: "s", error: "index empty" });
    expect(ev).toEqual({ ok: false, sessionId: "s", error: "index empty" });
  });

  test("AgentBriefError carries the gateway message", () => {
    const e = new AgentBriefError("expert", "s", "index empty");
    expect(e.message).toContain("index empty");
    expect(e.agent).toBe("expert");
  });
});

describe("briefReady synthesis provenance", () => {
  const ready = (synthesis?: unknown): Record<string, unknown> => ({
    sessionId: "expert_1",
    brief: "# hi",
    findings: expertFindings,
    ...(synthesis === undefined ? {} : { synthesis }),
  });

  const ARMS: SynthesisProvenance[] = [
    { attempted: false, reason: "disabled" },
    {
      attempted: true,
      used: true,
      model: "llama3",
      remote: false,
      persona: { tone: "terse", voice: "neutral" },
    },
    {
      attempted: true,
      used: false,
      reason: "contract_violation",
      violations: ["dropped a citation"],
      detail: "redacted",
    },
  ];

  test("each of the three synthesis arms is delivered as sent", () => {
    for (const synthesis of ARMS) {
      const ev = parseBriefReady("expert", ready(synthesis));
      expect(ev as unknown).toEqual({
        ok: true,
        sessionId: "expert_1",
        brief: "# hi",
        findings: expertFindings,
        synthesis,
      });
    }
  });

  test("an unknown field or reason inside synthesis passes through", () => {
    const synthesis = { attempted: false, reason: "a_newer_reason", extra: 1 };
    const ev = parseBriefReady("expert", ready(synthesis));
    expect((ev?.ok === true ? ev.synthesis : "no") as unknown).toEqual(synthesis);
  });

  test("without synthesis there is no key at all (absent, not undefined)", () => {
    const ev = parseBriefReady("expert", ready());
    expect(ev).not.toBeNull();
    expect(Object.hasOwn(ev as object, "synthesis")).toBe(false);
  });

  test("a malformed synthesis is dropped and the brief is still delivered", () => {
    for (const bad of [
      null,
      "deterministic",
      1,
      [],
      {},
      { attempted: "yes" },
      { used: true },
      { attempted: false },
      { attempted: false, reason: 123 },
      { attempted: true },
      { attempted: true, used: true, remote: false },
      { attempted: true, used: true, model: "m", remote: "no" },
      { attempted: true, used: true, model: "m", remote: false, persona: "x" },
      { attempted: true, used: false },
      { attempted: true, used: false, reason: "unchanged", violations: [1] },
      { attempted: true, used: false, reason: "unchanged", detail: 2 },
      { attempted: true, used: "maybe", reason: "unchanged" },
    ]) {
      const ev = parseBriefReady("expert", ready(bad));
      expect(ev).not.toBeNull();
      expect(ev?.ok).toBe(true);
      expect(Object.hasOwn(ev as object, "synthesis")).toBe(false);
      expect((ev?.ok === true ? ev.findings : null) as unknown).toEqual(expertFindings);
    }
  });

  test("subscribeAgentBrief delivers synthesis, and a bad one does not cost the brief", () => {
    const ipc = new FakeIpc();
    const seen: unknown[] = [];
    const sub = makeClient(ipc).subscribeAgentBrief("expert", (ev) => seen.push(ev));
    ipc.emit("expert.briefReady", ready(ARMS[0]));
    ipc.emit("expert.briefReady", ready({ attempted: 0 }));
    sub.dispose();
    expect(seen).toHaveLength(2);
    expect((seen[0] as { synthesis?: unknown }).synthesis).toEqual(ARMS[0]);
    expect(Object.hasOwn(seen[1] as object, "synthesis")).toBe(false);
  });
});
