import { describe, expect, test } from "bun:test";

import type { HitlRequest } from "../src/stream-events.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

describe("NimbusClient method dispatch", () => {
  test("agentInvoke sends defaults and omits undefined optionals", async () => {
    const ipc = new FakeIpc([{ reply: "ok" }]);
    await makeClient(ipc).agentInvoke("hello");
    expect(ipc.calls[0]).toEqual({
      method: "agent.invoke",
      params: { input: "hello", stream: false },
    });
  });

  test("agentInvoke includes sessionId + agent when provided", async () => {
    const ipc = new FakeIpc([{}]);
    await makeClient(ipc).agentInvoke("hi", { stream: true, sessionId: "s1", agent: "a1" });
    expect(ipc.calls[0]?.params).toEqual({
      input: "hi",
      stream: true,
      sessionId: "s1",
      agent: "a1",
    });
  });

  test("agentInvoke passes timeoutMs as the call's own timeout, not as a param", async () => {
    const ipc = new FakeIpc([{ reply: "ok" }, { reply: "ok" }]);
    await makeClient(ipc).agentInvoke("hello", { timeoutMs: 120_000 });
    await makeClient(ipc).agentInvoke("hello", { timeoutMs: 0 });
    expect(ipc.calls).toEqual([
      {
        method: "agent.invoke",
        params: { input: "hello", stream: false },
        opts: { timeoutMs: 120_000 },
      },
      { method: "agent.invoke", params: { input: "hello", stream: false }, opts: { timeoutMs: 0 } },
    ]);
  });

  test("getSessionTranscript / cancelStream / querySql / auditList route correctly", async () => {
    const ipc = new FakeIpc([
      { sessionId: "s", turns: [], hasMore: false },
      { ok: true },
      { rows: [] },
      [],
    ]);
    const c = makeClient(ipc);
    await c.getSessionTranscript({ sessionId: "s" });
    await c.cancelStream("stream-9");
    await c.querySql("SELECT 1");
    await c.auditList();
    expect(ipc.calls.map((x) => x.method)).toEqual([
      "engine.getSessionTranscript",
      "engine.cancelStream",
      "index.querySql",
      "audit.list",
    ]);
    expect(ipc.calls[1]?.params).toEqual({ streamId: "stream-9" });
    expect(ipc.calls[3]?.params).toEqual({ limit: 50 });
  });

  test("auditList passes a custom limit", async () => {
    const ipc = new FakeIpc([[]]);
    await makeClient(ipc).auditList(7);
    expect(ipc.calls[0]?.params).toEqual({ limit: 7 });
  });

  test("consentRespond sends requestId + approved and validates { ok }", async () => {
    const ipc = new FakeIpc([{ ok: true }]);
    const result = await makeClient(ipc).consentRespond({ requestId: "r1", approved: true });
    expect(ipc.calls[0]).toEqual({
      method: "consent.respond",
      params: { requestId: "r1", approved: true },
    });
    expect(result).toEqual({ ok: true });
  });

  test("consentRespond sends typed and answerSource under exactly those names", async () => {
    const ipc = new FakeIpc([{ ok: true }]);
    await makeClient(ipc).consentRespond({
      requestId: "r1",
      approved: true,
      typed: "github/acme/api",
      answerSource: "human",
    });
    expect(ipc.calls[0]).toEqual({
      method: "consent.respond",
      params: { requestId: "r1", approved: true, typed: "github/acme/api", answerSource: "human" },
    });
  });

  test("consentRespond sends an empty typed string as given, and omits unset fields", async () => {
    const ipc = new FakeIpc([{ ok: true }, { ok: true }]);
    const c = makeClient(ipc);
    await c.consentRespond({ requestId: "r1", approved: false, typed: "" });
    await c.consentRespond({ requestId: "r2", approved: true, answerSource: "script" });
    expect(ipc.calls[0]?.params).toEqual({ requestId: "r1", approved: false, typed: "" });
    expect(ipc.calls[1]?.params).toEqual({
      requestId: "r2",
      approved: true,
      answerSource: "script",
    });
  });

  test("consentRespond rejects an answerSource the Gateway does not accept, sending nothing", async () => {
    const ipc = new FakeIpc([{ ok: true }]);
    const c = makeClient(ipc);
    // @ts-expect-error "delegate" is a Gateway-internal source, not one a client may report
    const bad = c.consentRespond({ requestId: "r1", approved: true, answerSource: "delegate" });
    await expect(bad).rejects.toThrow(TypeError);
    expect(ipc.calls).toHaveLength(0);
  });

  test("consentRespond propagates a Gateway rejection (unknown/foreign request)", async () => {
    const ipc = new FakeIpc();
    ipc.call = async () => {
      throw new Error("Unknown or foreign consent request");
    };
    await expect(
      makeClient(ipc).consentRespond({ requestId: "bogus", approved: false }),
    ).rejects.toThrow(/Unknown or foreign consent request/);
  });

  test("askStream returns a handle with a string streamId", async () => {
    const ipc = new FakeIpc([{ streamId: "stream-1" }]);
    const h = makeClient(ipc).askStream("hi");
    expect(typeof h.streamId).toBe("string");
  });

  test("subscribeHitl forwards valid batches and filters malformed ones", () => {
    const ipc = new FakeIpc();
    const got: HitlRequest[] = [];
    makeClient(ipc).subscribeHitl((r) => got.push(r));
    ipc.emit("agent.hitlBatch", { requestId: "r1", prompt: "Approve?", streamId: "s1" });
    ipc.emit("agent.hitlBatch", { requestId: "r2", prompt: "No stream" });
    ipc.emit("agent.hitlBatch", { prompt: "no requestId" });
    ipc.emit("agent.hitlBatch", null);
    expect(got).toHaveLength(2);
    expect(got[0]).toMatchObject({ requestId: "r1", prompt: "Approve?", streamId: "s1" });
    expect(got[1]).toMatchObject({ requestId: "r2", prompt: "No stream" });
    expect(got[1]).not.toHaveProperty("streamId");
  });

  test("subscribeHitl surfaces a consent.request's actionType and confirmText", () => {
    const ipc = new FakeIpc();
    const got: HitlRequest[] = [];
    makeClient(ipc).subscribeHitl((r) => got.push(r));
    ipc.emit("consent.request", {
      requestId: "r1",
      prompt: "Merge?",
      actionType: "github.pullRequest.merge",
      confirmText: "github/acme/api#42",
    });
    ipc.emit("consent.request", { requestId: "r2", prompt: "Plain" });
    ipc.emit("consent.request", { requestId: "r3", prompt: "Bad", confirmText: 7 });
    expect(got[0]).toMatchObject({
      requestId: "r1",
      actionType: "github.pullRequest.merge",
      confirmText: "github/acme/api#42",
    });
    expect(got[1]).not.toHaveProperty("confirmText");
    expect(got[1]).not.toHaveProperty("actionType");
    expect(got[2]).not.toHaveProperty("confirmText");
  });

  test("subscribeHitl dispose() unregisters, so a torn-down consumer stops being called", () => {
    // The removable-handler rule: a leaked handler keeps a dead consumer
    // reachable from the live connection, and keeps delivering prompts to it.
    const ipc = new FakeIpc();
    const got: HitlRequest[] = [];
    const sub = makeClient(ipc).subscribeHitl((r) => got.push(r));

    ipc.emit("agent.hitlBatch", { requestId: "r1", prompt: "Approve?" });
    sub.dispose();
    ipc.emit("agent.hitlBatch", { requestId: "r2", prompt: "Approve?" });

    expect(got.map((r) => r.requestId)).toEqual(["r1"]);
    expect(ipc.notifHandlers.get("agent.hitlBatch")).toHaveLength(0);
    expect(ipc.notifHandlers.get("consent.request")).toHaveLength(0);
  });

  test("close disconnects the transport", async () => {
    const ipc = new FakeIpc();
    let disconnected = false;
    ipc.disconnect = async () => {
      disconnected = true;
    };
    await makeClient(ipc).close();
    expect(disconnected).toBe(true);
  });
});
