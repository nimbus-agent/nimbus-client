/** Types for sessions: transcripts, session memory, titles and pins. */

export type SessionTranscript = {
  sessionId: string;
  turns: Array<{
    role: "user" | "assistant";
    text: string;
    timestamp: number;
    auditLogId?: number;
  }>;
  hasMore: boolean;
};

/**
 * The role tag on a `session.*` memory chunk. Distinct from
 * {@link SessionTranscript}'s `"user" | "assistant"` turns — session memory
 * also stores `"tool"` chunks. Mirrors the Gateway's `SessionMemoryRole`
 * (`memory/session-memory-store.ts`).
 */
export type SessionMemoryRole = "user" | "assistant" | "tool";

/** Parameters for {@link NimbusClient.sessionAppend}. */
export type SessionAppendParams = {
  sessionId: string;
  /** Non-empty after trimming — the Gateway rejects `""` or whitespace-only text. */
  chunkText: string;
  role: SessionMemoryRole;
};

/** Parameters for {@link NimbusClient.sessionRecall}. */
export type SessionRecallParams = {
  sessionId: string;
  query: string;
  /** The Gateway clamps to 1..32; default 8. */
  topK?: number;
};

/**
 * A single semantic-search hit over a session's memory chunks. Mirrors the
 * Gateway's `SessionMemoryRecallHit` (`memory/session-memory-store.ts`).
 */
export type SessionRecallHit = {
  chunkText: string;
  role: SessionMemoryRole;
  createdAt: number;
  /** Vector distance — lower is a closer match. */
  distance: number;
};

/** Result of {@link NimbusClient.sessionRecall}. */
export type SessionRecallResult = {
  chunks: SessionRecallHit[];
};

/**
 * One session's summary, as returned by {@link NimbusClient.sessionList}.
 * Mirrors the Gateway's `listSessions()` row (`memory/session-memory-store.ts`).
 */
export type SessionListEntry = {
  sessionId: string;
  lastWriteAt: number;
  chunkCount: number;
  /** The owner's title for the session, or `null` (also `null` from a gateway older than titles and pins). */
  title: string | null;
  /**
   * Whether the session is pinned. A pinned session is listed first, and is kept out of a clear with
   * no id and out of the gateway's session expiry (`[session] memory_ttl_hours`).
   */
  pinned: boolean;
  /** When the session was pinned (ms since epoch), or `null` when it is not. */
  pinnedAt: number | null;
};

/** Result of {@link NimbusClient.sessionList}. */
export type SessionListResult = {
  sessions: SessionListEntry[];
};

/**
 * Parameters for {@link NimbusClient.sessionClear}. Omit or pass an empty
 * string for `sessionId` to clear every session (the Gateway's "clear all"
 * path), matching `handleSessionClear`'s treatment of a blank id.
 */
export type SessionClearParams = {
  sessionId?: string;
};

/**
 * Result of {@link NimbusClient.sessionClear}. `cleared` is `"all"` when
 * every session was cleared, otherwise the cleared session's id.
 */
export type SessionClearResult = {
  ok: boolean;
  cleared: string;
  /**
   * On a clear with no id, how many pinned sessions were kept: a pin keeps its session out of a
   * clear-all. Absent on a clear by id, and from a gateway older than titles and pins.
   */
  keptPinned?: number;
};

/**
 * Parameters for {@link NimbusClient.sessionSetTitle}. `title` is 1 to 200 characters after
 * trimming, with no control characters; `null` clears it. The gateway refuses a session it holds no
 * messages for (`ERR_SESSION_NOT_FOUND`).
 */
export type SessionSetTitleParams = {
  sessionId: string;
  title: string | null;
};

/** Result of {@link NimbusClient.sessionSetTitle}: the session and the title as stored (trimmed). */
export type SessionSetTitleResult = {
  ok: boolean;
  sessionId: string;
  title: string | null;
};

/** Parameters for {@link NimbusClient.sessionSetPinned}. */
export type SessionSetPinnedParams = {
  sessionId: string;
  pinned: boolean;
};

/**
 * Result of {@link NimbusClient.sessionSetPinned}. Pinning an already pinned session keeps its
 * original `pinnedAt`; unpinning returns `null`.
 */
export type SessionSetPinnedResult = {
  ok: boolean;
  sessionId: string;
  pinned: boolean;
  pinnedAt: number | null;
};
