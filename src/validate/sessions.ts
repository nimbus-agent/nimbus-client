/** Guards for sessions and the kind a connection declared. */

import type { DeclaredClientKind } from "../client-kind.js";
import type {
  SessionClearResult,
  SessionListEntry,
  SessionListResult,
  SessionMemoryRole,
  SessionRecallHit,
  SessionRecallResult,
  SessionSetPinnedResult,
  SessionSetTitleResult,
  SessionTranscript,
} from "../sessions.js";
import {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
} from "./readers.js";

export function validateSessionTranscript(method: string, v: unknown): SessionTranscript {
  const o = record(method, v);
  const turns = arr(method, o["turns"]).map((t) => {
    const to = record(method, t);
    const role = str(method, to, "role");
    if (role !== "user" && role !== "assistant") {
      throw new IpcResponseError(method, `turn "role" must be "user" or "assistant"`);
    }
    const turn: SessionTranscript["turns"][number] = {
      role,
      text: str(method, to, "text"),
      timestamp: num(method, to, "timestamp"),
    };
    if (to["auditLogId"] !== undefined) turn.auditLogId = num(method, to, "auditLogId");
    return turn;
  });
  return { sessionId: str(method, o, "sessionId"), turns, hasMore: bool(method, o, "hasMore") };
}

function validateSessionMemoryRole(
  method: string,
  o: Record<string, unknown>,
  key: string,
): SessionMemoryRole {
  const v = o[key];
  if (v !== "user" && v !== "assistant" && v !== "tool") {
    throw new IpcResponseError(method, `"${key}" must be "user", "assistant", or "tool"`);
  }
  return v;
}

function validateSessionRecallHit(method: string, v: unknown): SessionRecallHit {
  const o = record(method, v);
  return {
    chunkText: str(method, o, "chunkText"),
    role: validateSessionMemoryRole(method, o, "role"),
    createdAt: num(method, o, "createdAt"),
    distance: num(method, o, "distance"),
  };
}

/** Result of `session.recall`. */
export function validateSessionRecall(method: string, v: unknown): SessionRecallResult {
  const o = record(method, v);
  return { chunks: arr(method, o["chunks"]).map((c) => validateSessionRecallHit(method, c)) };
}

function validateSessionListEntry(method: string, v: unknown): SessionListEntry {
  const o = record(method, v);
  // A gateway older than titles and pins sends none of the three: that reads as untitled and
  // unpinned. A field that is sent must have its type.
  return {
    sessionId: str(method, o, "sessionId"),
    lastWriteAt: num(method, o, "lastWriteAt"),
    chunkCount: num(method, o, "chunkCount"),
    title: o["title"] === undefined ? null : nullableStr(method, o, "title"),
    pinned: o["pinned"] === undefined ? false : bool(method, o, "pinned"),
    pinnedAt: o["pinnedAt"] === undefined ? null : nullableNum(method, o, "pinnedAt"),
  };
}

/** Result of `session.list`. */
export function validateSessionList(method: string, v: unknown): SessionListResult {
  const o = record(method, v);
  return {
    sessions: arr(method, o["sessions"]).map((s) => validateSessionListEntry(method, s)),
  };
}

/** Result of `session.clear`. */
export function validateSessionClear(method: string, v: unknown): SessionClearResult {
  const o = record(method, v);
  const out: SessionClearResult = { ok: bool(method, o, "ok"), cleared: str(method, o, "cleared") };
  if (o["keptPinned"] !== undefined) out.keptPinned = num(method, o, "keptPinned");
  return out;
}

/** Result of `session.setTitle`. */
export function validateSessionSetTitle(method: string, v: unknown): SessionSetTitleResult {
  const o = record(method, v);
  return {
    ok: bool(method, o, "ok"),
    sessionId: str(method, o, "sessionId"),
    title: nullableStr(method, o, "title"),
  };
}

/** Result of `session.setPinned`. */
export function validateSessionSetPinned(method: string, v: unknown): SessionSetPinnedResult {
  const o = record(method, v);
  return {
    ok: bool(method, o, "ok"),
    sessionId: str(method, o, "sessionId"),
    pinned: bool(method, o, "pinned"),
    pinnedAt: nullableNum(method, o, "pinnedAt"),
  };
}

const DECLARED_KINDS: ReadonlySet<string> = new Set(["cli", "ui", "editor", "mcp"]);

/**
 * Result of `session.declareKind`: `{ kind }`, the kind the gateway kept for the connection. A kind
 * this client does not know reads as `unknown`, the gateway's own word for an unrecognised one,
 * rather than as a stronger kind.
 */
export function validateDeclareKind(method: string, v: unknown): DeclaredClientKind {
  const kind = str(method, record(method, v), "kind");
  return DECLARED_KINDS.has(kind) ? (kind as DeclaredClientKind) : "unknown";
}
