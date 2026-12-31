/**
 * The mock's side of `../nimbus-client/conversation.ts`.
 */

import type { AgentChoice } from "../agent-choice.js";
import type { ConsentRespondParams } from "../consent.js";
import type { MemoryListParams, MemoryListResult } from "../memory.js";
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
import type {
  AskStreamHandle,
  AskStreamOptions,
  HitlRequest,
  StreamEvent,
} from "../stream-events.js";
import { fixturesOf, MockCore } from "./core.js";

export class MockConversation extends MockCore {
  agentInvoke(
    _input: string,
    _options?: { stream?: boolean; sessionId?: string; agent?: string; timeoutMs?: number },
  ): Promise<{ reply?: string; agentChoice?: AgentChoice } & Record<string, unknown>> {
    return Promise.resolve({ reply: fixturesOf(this).reply ?? "[MockClient] agent.invoke" });
  }

  askStream(_input: string, opts?: AskStreamOptions): AskStreamHandle {
    const tokens = fixturesOf(this).streamTokens ?? ["mock", " token"];
    const reply = fixturesOf(this).reply ?? tokens.join("");
    let i = 0;
    let cancelled = false;
    const nextResult = (): IteratorResult<StreamEvent> => {
      if (opts?.signal?.aborted) cancelled = true;
      if (cancelled) return { value: undefined, done: true };
      if (i < tokens.length) {
        const text = tokens[i] as string;
        i += 1;
        return { value: { type: "token", text }, done: false };
      }
      if (i === tokens.length) {
        i += 1;
        return {
          value: { type: "done", reply, sessionId: "mock-session" },
          done: false,
        };
      }
      return { value: undefined, done: true };
    };
    const handle: AskStreamHandle = {
      streamId: "mock-stream",
      cancel(): Promise<void> {
        cancelled = true;
        return Promise.resolve();
      },
      [Symbol.asyncIterator](): AsyncIterator<StreamEvent> {
        return {
          next(): Promise<IteratorResult<StreamEvent>> {
            return Promise.resolve(nextResult());
          },
          return(): Promise<IteratorResult<StreamEvent>> {
            cancelled = true;
            return Promise.resolve({ value: undefined, done: true });
          },
        };
      },
    };
    return handle;
  }

  subscribeHitl(_handler: (req: HitlRequest) => void): { dispose(): void } {
    return { dispose: () => undefined };
  }

  consentRespond(_params: ConsentRespondParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  getSessionTranscript(_params: { sessionId: string; limit?: number }): Promise<SessionTranscript> {
    return Promise.resolve({ sessionId: "mock-session", turns: [], hasMore: false });
  }

  cancelStream(): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  sessionAppend(_params: SessionAppendParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  sessionRecall(_params: SessionRecallParams): Promise<SessionRecallResult> {
    return Promise.resolve(fixturesOf(this).sessionRecall ?? { chunks: [] });
  }

  sessionList(): Promise<SessionListResult> {
    return Promise.resolve(fixturesOf(this).sessionList ?? { sessions: [] });
  }

  sessionClear(_params?: SessionClearParams): Promise<SessionClearResult> {
    return Promise.resolve({ ok: true, cleared: "all" });
  }

  /** Echoes the title back, as the gateway does for a session it holds. */
  sessionSetTitle(params: SessionSetTitleParams): Promise<SessionSetTitleResult> {
    return Promise.resolve({ ok: true, sessionId: params.sessionId, title: params.title });
  }

  /** Echoes the pin back, stamped now when pinned and `null` when not. */
  sessionSetPinned(params: SessionSetPinnedParams): Promise<SessionSetPinnedResult> {
    return Promise.resolve({
      ok: true,
      sessionId: params.sessionId,
      pinned: params.pinned,
      pinnedAt: params.pinned ? Date.now() : null,
    });
  }

  memoryList(_params?: MemoryListParams): Promise<MemoryListResult> {
    return Promise.resolve(
      fixturesOf(this).memoryList ?? {
        enabled: false,
        retentionDays: 0,
        pendingTurns: 0,
        total: 0,
        memories: [],
      },
    );
  }
}
