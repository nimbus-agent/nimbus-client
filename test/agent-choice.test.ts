import { describe, expect, test } from "bun:test";

import { FakeIpc, makeClient } from "./_fake-ipc.ts";

const invoke = (reply: Record<string, unknown>) =>
  makeClient(new FakeIpc([reply])).agentInvoke("hi", { agent: "devops" });

describe("agentInvoke agentChoice", () => {
  test("carries which agent answered, a newer agent and unknown keys included", async () => {
    const agentChoice = { requested: "Sec", answeredBy: "security", known: true, future: 1 };
    expect(await invoke({ reply: "r", agentChoice })).toEqual({ reply: "r", agentChoice });
  });

  test("an older gateway's reply has no agentChoice key", async () => {
    expect(await invoke({ reply: "r", modelMeta: {} })).toEqual({ reply: "r", modelMeta: {} });
  });

  test("a malformed one is left out and the answer kept", async () => {
    const good = { requested: "x", answeredBy: "nimbus", known: false };
    for (const bad of [
      null,
      "nimbus",
      [],
      { ...good, requested: 1 },
      { ...good, answeredBy: null },
      { ...good, known: "no" },
    ]) {
      const out = await invoke({ reply: "r", agentChoice: bad });
      expect(out).toEqual({ reply: "r" });
      expect("agentChoice" in out).toBe(false);
    }
  });
});
