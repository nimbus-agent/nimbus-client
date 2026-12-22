// Session methods through the client.

import { describe, expect, test } from "bun:test";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

describe("NimbusClient method dispatch", () => {
  test("sessionAppend sends sessionId/chunkText/role and validates { ok }", async () => {
    const ipc = new FakeIpc([{ ok: true }]);
    const result = await makeClient(ipc).sessionAppend({
      sessionId: "s1",
      chunkText: "hello there",
      role: "assistant",
    });
    expect(ipc.calls[0]).toEqual({
      method: "session.append",
      params: { sessionId: "s1", chunkText: "hello there", role: "assistant" },
    });
    expect(result).toEqual({ ok: true });
  });

  test("sessionRecall forwards sessionId/query/topK and validates chunks", async () => {
    const ipc = new FakeIpc([
      {
        chunks: [
          { chunkText: "hit one", role: "user", createdAt: 100, distance: 0.1 },
          { chunkText: "hit two", role: "tool", createdAt: 200, distance: 0.4 },
        ],
      },
    ]);
    const result = await makeClient(ipc).sessionRecall({
      sessionId: "s1",
      query: "find me",
      topK: 4,
    });
    expect(ipc.calls[0]).toEqual({
      method: "session.recall",
      params: { sessionId: "s1", query: "find me", topK: 4 },
    });
    expect(result).toEqual({
      chunks: [
        { chunkText: "hit one", role: "user", createdAt: 100, distance: 0.1 },
        { chunkText: "hit two", role: "tool", createdAt: 200, distance: 0.4 },
      ],
    });
  });

  test("sessionRecall tolerates an omitted topK", async () => {
    const ipc = new FakeIpc([{ chunks: [] }]);
    await makeClient(ipc).sessionRecall({ sessionId: "s1", query: "q" });
    expect(ipc.calls[0]?.params).toEqual({ sessionId: "s1", query: "q", topK: undefined });
  });

  test("sessionList sends no params and validates the session summaries", async () => {
    const ipc = new FakeIpc([
      { sessions: [{ sessionId: "s1", lastWriteAt: 1000, chunkCount: 3 }] },
    ]);
    const result = await makeClient(ipc).sessionList();
    expect(ipc.calls[0]).toEqual({ method: "session.list", params: undefined });
    expect(result).toEqual({
      sessions: [
        {
          sessionId: "s1",
          lastWriteAt: 1000,
          chunkCount: 3,
          title: null,
          pinned: false,
          pinnedAt: null,
        },
      ],
    });
  });

  test("sessionClear forwards sessionId and validates { ok, cleared }", async () => {
    const ipc = new FakeIpc([{ ok: true, cleared: "s1" }]);
    const result = await makeClient(ipc).sessionClear({ sessionId: "s1" });
    expect(ipc.calls[0]).toEqual({ method: "session.clear", params: { sessionId: "s1" } });
    expect(result).toEqual({ ok: true, cleared: "s1" });
  });

  test("sessionClear with no params clears every session", async () => {
    const ipc = new FakeIpc([{ ok: true, cleared: "all" }]);
    const result = await makeClient(ipc).sessionClear();
    expect(ipc.calls[0]).toEqual({ method: "session.clear", params: { sessionId: undefined } });
    expect(result).toEqual({ ok: true, cleared: "all" });
  });
});
