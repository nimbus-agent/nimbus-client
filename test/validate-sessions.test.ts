// Guards for session replies.

import { describe, expect, test } from "bun:test";
import {
  validateSessionClear,
  validateSessionList,
  validateSessionRecall,
  validateSessionTranscript,
} from "../src/validate.ts";

describe("validate — happy paths", () => {
  test("validateSessionTranscript accepts turns and optional auditLogId", () => {
    const t = validateSessionTranscript("m", {
      sessionId: "s",
      hasMore: false,
      turns: [{ role: "user", text: "hi", timestamp: 1, auditLogId: 9 }],
    });
    expect(t.turns[0]).toEqual({ role: "user", text: "hi", timestamp: 1, auditLogId: 9 });
  });

  test("validateSessionTranscript leaves auditLogId off a turn that has none", () => {
    // Absent, not `auditLogId: undefined`: toEqual cannot tell those two apart,
    // so the hasOwn check below is what holds the key off the turn.
    const t = validateSessionTranscript("m", {
      sessionId: "s",
      hasMore: true,
      turns: [{ role: "assistant", text: "hello", timestamp: 2 }],
    });
    expect(t).toEqual({
      sessionId: "s",
      hasMore: true,
      turns: [{ role: "assistant", text: "hello", timestamp: 2 }],
    });
    expect(Object.hasOwn(t.turns[0] ?? {}, "auditLogId")).toBe(false);
  });

  test("validateSessionRecall accepts chunks with each memory role", () => {
    const out = validateSessionRecall("session.recall", {
      chunks: [
        { chunkText: "a", role: "user", createdAt: 1, distance: 0.1 },
        { chunkText: "b", role: "assistant", createdAt: 2, distance: 0.2 },
        { chunkText: "c", role: "tool", createdAt: 3, distance: 0.3 },
      ],
    });
    expect(out.chunks).toHaveLength(3);
    expect(out.chunks[2]?.role).toBe("tool");
  });

  test("validateSessionRecall accepts an empty chunks array", () => {
    expect(validateSessionRecall("session.recall", { chunks: [] })).toEqual({ chunks: [] });
  });

  test("validateSessionList accepts session summaries", () => {
    const out = validateSessionList("session.list", {
      sessions: [{ sessionId: "s1", lastWriteAt: 100, chunkCount: 5 }],
    });
    expect(out.sessions).toEqual([
      {
        sessionId: "s1",
        lastWriteAt: 100,
        chunkCount: 5,
        title: null,
        pinned: false,
        pinnedAt: null,
      },
    ]);
  });

  test("validateSessionClear accepts a single-session and an all-sessions result", () => {
    expect(validateSessionClear("session.clear", { ok: true, cleared: "s1" })).toEqual({
      ok: true,
      cleared: "s1",
    });
    expect(validateSessionClear("session.clear", { ok: true, cleared: "all" })).toEqual({
      ok: true,
      cleared: "all",
    });
  });
});

describe("validate — rejections throw IpcResponseError", () => {
  test("transcript with an invalid role", () => {
    expect(() =>
      validateSessionTranscript("m", {
        sessionId: "s",
        hasMore: false,
        turns: [{ role: "system", text: "x", timestamp: 1 }],
      }),
    ).toThrow(/"role" must be/);
  });

  test("validateSessionRecall rejects an invalid chunk role", () => {
    expect(() =>
      validateSessionRecall("session.recall", {
        chunks: [{ chunkText: "a", role: "system", createdAt: 1, distance: 0.1 }],
      }),
    ).toThrow(/"role" must be "user", "assistant", or "tool"/);
  });

  test("validateSessionRecall rejects a non-array chunks", () => {
    expect(() => validateSessionRecall("session.recall", { chunks: "nope" })).toThrow(
      /expected an array/,
    );
  });

  test("validateSessionList rejects a non-numeric chunkCount", () => {
    expect(() =>
      validateSessionList("session.list", {
        sessions: [{ sessionId: "s1", lastWriteAt: 1, chunkCount: "many" }],
      }),
    ).toThrow(/"chunkCount" must be a finite number/);
  });

  test("validateSessionClear rejects a missing cleared field", () => {
    expect(() => validateSessionClear("session.clear", { ok: true })).toThrow(
      /"cleared" must be a string/,
    );
  });
});
