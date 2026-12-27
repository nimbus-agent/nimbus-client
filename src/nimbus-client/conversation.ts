/**
 * Asking the agent: replies, streams, consent requests, and the sessions and memories they leave.
 */

import type { AgentChoice } from "../agent-choice.js";
import { createAskStream } from "../ask-stream.js";
import { CONSENT_ANSWER_SOURCES, type ConsentRespondParams } from "../consent.js";
import {
  type MemoryListParams,
  type MemoryListResult,
  memoryListWireParams,
  validateMemoryList,
} from "../memory.js";
import type { NimbusClient, NimbusClientOptions } from "../nimbus-client.js";
import type {
  SessionAppendParams,
  SessionClearParams,
  SessionClearResult,
  SessionListResult,
  SessionRecallParams,
  SessionRecallResult,
  SessionSetPinnedParams,
  SessionSetPinnedResult,
  SessionSetTitleParams,
  SessionSetTitleResult,
  SessionTranscript,
} from "../sessions.js";
import type { AskStreamHandle, AskStreamOptions, HitlRequest } from "../stream-events.js";
import {
  validateAgentInvoke,
  validateOk,
  validateSessionClear,
  validateSessionList,
  validateSessionRecall,
  validateSessionSetPinned,
  validateSessionSetTitle,
  validateSessionTranscript,
} from "../validate.js";
import { ClientCore, ipcOf, pendingWaitsOf } from "./core.js";
import { subscribeToNotifications } from "./subscribe.js";

/** The consent request a notification carries, or `null` when it has no id or prompt. */
function readHitlRequest(params: unknown): HitlRequest | null {
  if (typeof params !== "object" || params === null) return null;
  const p = params as Record<string, unknown>;
  if (typeof p["requestId"] !== "string" || typeof p["prompt"] !== "string") return null;
  return {
    requestId: p["requestId"],
    prompt: p["prompt"],
    details: p["details"],
    ...(typeof p["streamId"] === "string" ? { streamId: p["streamId"] } : {}),
    ...(typeof p["actionType"] === "string" ? { actionType: p["actionType"] } : {}),
    ...(typeof p["confirmText"] === "string" ? { confirmText: p["confirmText"] } : {}),
  };
}

export class ConversationClient extends ClientCore {
  async agentInvoke(
    input: string,
    options?: { stream?: boolean; sessionId?: string; agent?: string; timeoutMs?: number },
  ): Promise<{ reply?: string; agentChoice?: AgentChoice } & Record<string, unknown>> {
    const raw = await ipcOf(this).call(
      "agent.invoke",
      {
        input,
        stream: options?.stream ?? false,
        ...(options?.sessionId === undefined ? {} : { sessionId: options.sessionId }),
        ...(options?.agent === undefined ? {} : { agent: options.agent }),
      },
      options?.timeoutMs === undefined ? undefined : { timeoutMs: options.timeoutMs },
    );
    return validateAgentInvoke("agent.invoke", raw);
  }

  askStream(input: string, opts?: AskStreamOptions): AskStreamHandle {
    return createAskStream(ipcOf(this), input, opts, pendingWaitsOf(this));
  }

  subscribeHitl(handler: (req: HitlRequest) => void): { dispose(): void } {
    // `agent.hitlBatch` is what this client has always listened to; the Gateway's own consent
    // prompt is `consent.request`, which also carries `actionType` and `confirmText`.
    return subscribeToNotifications(
      ipcOf(this),
      [
        ["agent.hitlBatch", readHitlRequest],
        ["consent.request", readHitlRequest],
      ],
      handler,
    );
  }

  /**
   * Reply to a pending HITL request delivered via {@link NimbusClient.subscribeHitl}.
   * `requestId` must match the one on the `HitlRequest`; the Gateway rejects
   * unknown, foreign (another client's), or already-answered request ids.
   */
  async consentRespond(params: ConsentRespondParams): Promise<{ ok: boolean }> {
    const { typed, answerSource } = params;
    if (
      answerSource !== undefined &&
      !(CONSENT_ANSWER_SOURCES as readonly unknown[]).includes(answerSource)
    ) {
      // A JS caller can bypass the type; the Gateway would treat this as a denial, so fail loudly.
      throw new TypeError(
        `consentRespond: answerSource must be one of ${CONSENT_ANSWER_SOURCES.join(", ")}`,
      );
    }
    const raw = await ipcOf(this).call("consent.respond", {
      requestId: params.requestId,
      approved: params.approved,
      ...(typed === undefined ? {} : { typed }),
      ...(answerSource === undefined ? {} : { answerSource }),
    });
    return validateOk("consent.respond", raw);
  }

  async getSessionTranscript(params: {
    sessionId: string;
    limit?: number;
  }): Promise<SessionTranscript> {
    const raw = await ipcOf(this).call("engine.getSessionTranscript", params);
    return validateSessionTranscript("engine.getSessionTranscript", raw);
  }

  async cancelStream(streamId: string): Promise<{ ok: boolean }> {
    const raw = await ipcOf(this).call("engine.cancelStream", { streamId });
    return validateOk("engine.cancelStream", raw);
  }

  /** Append a chunk to a session's memory (read-write). */
  async sessionAppend(params: SessionAppendParams): Promise<{ ok: boolean }> {
    const raw = await ipcOf(this).call("session.append", {
      sessionId: params.sessionId,
      chunkText: params.chunkText,
      role: params.role,
    });
    return validateOk("session.append", raw);
  }

  /** Semantic search over a session's memory chunks (read-only). */
  async sessionRecall(params: SessionRecallParams): Promise<SessionRecallResult> {
    const raw = await ipcOf(this).call("session.recall", {
      sessionId: params.sessionId,
      query: params.query,
      topK: params.topK,
    });
    return validateSessionRecall("session.recall", raw);
  }

  /** List known sessions with their last-write time and chunk count (read-only). */
  async sessionList(): Promise<SessionListResult> {
    return validateSessionList("session.list", await ipcOf(this).call("session.list"));
  }

  /**
   * Clear one session's memory, or every session when `sessionId` is
   * omitted or `""`.
   */
  async sessionClear(params: SessionClearParams = {}): Promise<SessionClearResult> {
    const raw = await ipcOf(this).call("session.clear", { sessionId: params.sessionId });
    return validateSessionClear("session.clear", raw);
  }

  /**
   * Name a session, or clear its title with `null`. Served only to a connection that declared
   * `cli`, `ui` or `editor` ({@link NimbusClientOptions.kind}); any other is refused with
   * `ERR_SESSION_FORBIDDEN_CLIENT`. A gateway older than titles and pins answers "method not found".
   */
  async sessionSetTitle(params: SessionSetTitleParams): Promise<SessionSetTitleResult> {
    const raw = await ipcOf(this).call("session.setTitle", {
      sessionId: params.sessionId,
      title: params.title,
    });
    return validateSessionSetTitle("session.setTitle", raw);
  }

  /**
   * Pin or unpin a session. A pin keeps the session out of a clear with no id and out of the
   * gateway's session expiry, so its messages are kept until it is unpinned or cleared by id. Served
   * to the same kinds as {@link NimbusClient.sessionSetTitle}.
   */
  async sessionSetPinned(params: SessionSetPinnedParams): Promise<SessionSetPinnedResult> {
    const raw = await ipcOf(this).call("session.setPinned", {
      sessionId: params.sessionId,
      pinned: params.pinned,
    });
    return validateSessionSetPinned("session.setPinned", raw);
  }

  /**
   * The owner's long-term episodic memories (`memory.list`), with the store's status, one page at a
   * time: `total` counts every retained memory, so page with `offset` until you have them all.
   * Needs a connection opened with `kind` `cli`, `ui` or `editor`: any other is refused with
   * `ERR_MEMORY_FORBIDDEN_CLIENT`. Read-only, from the local database: no model, nothing written;
   * `memory.forget` is not exposed. Refused with `ERR_MEMORY_UNAVAILABLE` on a demo gateway or one
   * without episodic memory. `limit` outside 1 to 500 or a negative `offset` is refused, not clamped.
   * The namespace is refused over the LAN.
   */
  async memoryList(params: MemoryListParams = {}): Promise<MemoryListResult> {
    const raw = await ipcOf(this).call("memory.list", memoryListWireParams(params));
    return validateMemoryList("memory.list", raw);
  }
}
