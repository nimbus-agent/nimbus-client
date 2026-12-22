/**
 * The built-in agents (`agents.*`) and the notifications that deliver their briefs.
 */

import type {
  BriefFor,
  CatchupBrief,
  ChangelogBrief,
  ConflictBrief,
  DecisionsBrief,
  ExcellenceBrief,
  ExpertBrief,
  GhostBrief,
  GlossaryBrief,
  HuddleBrief,
  ImpactBrief,
  JanitorBrief,
  NegotiateBrief,
  OncallBrief,
  OwnershipBrief,
  PreflightBrief,
  PremortemBrief,
  StandupBrief,
  WhyBrief,
  WhyPeek,
} from "@nimbus-dev/sdk";
import {
  AgentBriefError,
  type AgentBriefEvent,
  type AgentParamsFor,
  AgentTimeoutError,
  type CatchupParams,
  type ChangelogParams,
  type ConflictsParams,
  DEFAULT_AGENT_TIMEOUT_MS,
  type DecisionsParams,
  type ExcellenceParams,
  type ExpertParams,
  type GhostParams,
  type GlossaryParams,
  type HuddleParams,
  type ImpactParams,
  type JanitorParams,
  type NegotiateParams,
  type OncallParams,
  type OwnershipParams,
  type PreflightParams,
  type PremortemParams,
  parseBriefError,
  parseBriefReady,
  type StandupParams,
  type SupportedAgentName,
  type WhyParams,
} from "../agents.js";
import { effectiveTimeoutMs, isJsonRpcError } from "../ipc-transport.js";
import { validateAgentSession, validateWhyPeek } from "../validate.js";
import { ConversationClient } from "./conversation.js";
import { ipcOf, pendingBriefWaitsOf } from "./core.js";
import { subscribeToNotifications } from "./subscribe.js";

/**
 * The transport's own timeout (`IPCClient.call`'s message prefix), not a gateway's JSON-RPC
 * error that merely says it timed out. The same test `ProvingIPCClient` makes.
 */
function isTransportTimeout(e: unknown): boolean {
  return !isJsonRpcError(e) && e instanceof Error && e.message.startsWith("IPC request timed out");
}

export class AgentBriefClient extends ConversationClient {
  /**
   * Observe both completion notifications for one agent.
   *
   * Registers on `<agent>.briefReady` AND `<agent>.briefError`; `dispose()`
   * removes both. Generic over the agent NAME so a ninth agent costs one
   * `AGENT_NAMES` entry rather than a new method.
   */
  subscribeAgentBrief<A extends SupportedAgentName>(
    agent: A,
    handler: (ev: AgentBriefEvent<A>) => void,
  ): { dispose(): void } {
    return subscribeToNotifications<AgentBriefEvent<A>>(
      ipcOf(this),
      [
        [`${agent}.briefReady`, (params) => parseBriefReady(agent, params)],
        [`${agent}.briefError`, (params) => parseBriefError<A>(params)],
      ],
      handler,
    );
  }

  /**
   * Fire an agent and await its brief.
   *
   * Ordering matters: the gateway starts the work before the RPC response is
   * parsed (`emit-brief.ts` fires its async IIFE immediately), so we subscribe
   * FIRST and buffer anything that arrives before `sessionId` is known, then
   * drain the buffer. Without the buffer a fast agent's notification is
   * dropped; without the sessionId filter two concurrent runs swap results.
   */
  private async runAgent<A extends SupportedAgentName>(
    agent: A,
    params: AgentParamsFor<A>,
    opts?: { timeoutMs?: number },
  ): Promise<BriefFor<A>> {
    // One budget for the ack and the brief together: the ack gets all of it, the brief wait
    // gets what the ack left. `0` or a non-finite value disables both — never an immediate
    // AgentTimeoutError — and a value past the timer ceiling is capped, as the transport does.
    const requestedMs = opts?.timeoutMs ?? DEFAULT_AGENT_TIMEOUT_MS;
    const budgetMs = effectiveTimeoutMs(requestedMs);
    const startedAt = performance.now();
    const buffered: AgentBriefEvent<A>[] = [];
    let sessionId: string | null = null;
    let deliver: ((ev: AgentBriefEvent<A>) => void) | null = null;

    const sub = this.subscribeAgentBrief(agent, (ev) => {
      if (sessionId === null) {
        buffered.push(ev);
        return;
      }
      if (ev.sessionId === sessionId) deliver?.(ev);
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    // The brief wait ends on its notification, its budget, or the connection going away: an
    // unexpected close (the transport's `onClose`) or this client's own `close()`, which runs
    // no close handler. Without these a `timeoutMs: 0` wait would outlive the connection.
    let failWait: ((err: Error) => void) | undefined;
    try {
      const method = `agents.${agent}`;
      // Only a caller's explicit budget bounds the ack; absent, the connection's timeout does,
      // as it always has. Inside an explicit budget, the ack running out is the budget running
      // out: one budget, one error (`AgentTimeoutError`, with no session id yet).
      let raw: unknown;
      try {
        raw = await ipcOf(this).call<unknown>(
          method,
          params,
          opts?.timeoutMs === undefined ? undefined : { timeoutMs: requestedMs },
        );
      } catch (e) {
        if (opts?.timeoutMs !== undefined && isTransportTimeout(e)) {
          throw new AgentTimeoutError(agent, "", budgetMs ?? requestedMs);
        }
        throw e;
      }
      const sid = validateAgentSession(method, raw).sessionId;
      sessionId = sid;

      const ev = await new Promise<AgentBriefEvent<A>>((resolve, reject) => {
        deliver = resolve;
        const early = buffered.find((b) => b.sessionId === sid);
        if (early !== undefined) {
          resolve(early);
          return;
        }
        failWait = reject;
        ipcOf(this).onClose(reject);
        pendingBriefWaitsOf(this).add(reject);
        if (budgetMs === undefined) return;
        const remaining = budgetMs - (performance.now() - startedAt);
        if (remaining <= 0) {
          reject(new AgentTimeoutError(agent, sid, budgetMs));
          return;
        }
        timer = setTimeout(() => {
          reject(new AgentTimeoutError(agent, sid, budgetMs));
        }, remaining);
      });

      if (!ev.ok) throw new AgentBriefError(agent, ev.sessionId, ev.error);
      return ev.findings;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (failWait !== undefined) {
        ipcOf(this).offClose(failWait);
        pendingBriefWaitsOf(this).delete(failWait);
      }
      sub.dispose();
    }
  }

  agentsExpert(p: ExpertParams, o?: { timeoutMs?: number }): Promise<ExpertBrief> {
    return this.runAgent("expert", p, o);
  }

  agentsImpact(p: ImpactParams, o?: { timeoutMs?: number }): Promise<ImpactBrief> {
    return this.runAgent("impact", p, o);
  }

  agentsCatchup(p?: CatchupParams, o?: { timeoutMs?: number }): Promise<CatchupBrief> {
    return this.runAgent("catchup", p ?? {}, o);
  }

  agentsGhost(p: GhostParams, o?: { timeoutMs?: number }): Promise<GhostBrief> {
    return this.runAgent("ghost", p, o);
  }

  agentsConflicts(p: ConflictsParams, o?: { timeoutMs?: number }): Promise<ConflictBrief> {
    return this.runAgent("conflicts", p, o);
  }

  agentsHuddle(p?: HuddleParams, o?: { timeoutMs?: number }): Promise<HuddleBrief> {
    return this.runAgent("huddle", p ?? {}, o);
  }

  agentsJanitor(p: JanitorParams, o?: { timeoutMs?: number }): Promise<JanitorBrief> {
    return this.runAgent("janitor", p, o);
  }

  agentsPreflight(p: PreflightParams, o?: { timeoutMs?: number }): Promise<PreflightBrief> {
    return this.runAgent("preflight", p, o);
  }

  agentsWhy(p: WhyParams, o?: { timeoutMs?: number }): Promise<WhyBrief> {
    return this.runAgent("why", p, o);
  }

  agentsOwnership(p?: OwnershipParams, o?: { timeoutMs?: number }): Promise<OwnershipBrief> {
    return this.runAgent("ownership", p ?? {}, o);
  }

  agentsDecisions(p?: DecisionsParams, o?: { timeoutMs?: number }): Promise<DecisionsBrief> {
    return this.runAgent("decisions", p ?? {}, o);
  }

  agentsGlossary(p?: GlossaryParams, o?: { timeoutMs?: number }): Promise<GlossaryBrief> {
    return this.runAgent("glossary", p ?? {}, o);
  }

  agentsChangelog(p?: ChangelogParams, o?: { timeoutMs?: number }): Promise<ChangelogBrief> {
    return this.runAgent("changelog", p ?? {}, o);
  }

  agentsPremortem(p: PremortemParams, o?: { timeoutMs?: number }): Promise<PremortemBrief> {
    return this.runAgent("premortem", p, o);
  }

  agentsOncall(p?: OncallParams, o?: { timeoutMs?: number }): Promise<OncallBrief> {
    return this.runAgent("oncall", p ?? {}, o);
  }

  agentsStandup(p?: StandupParams, o?: { timeoutMs?: number }): Promise<StandupBrief> {
    return this.runAgent("standup", p ?? {}, o);
  }

  agentsNegotiate(p?: NegotiateParams, o?: { timeoutMs?: number }): Promise<NegotiateBrief> {
    return this.runAgent("negotiate", p ?? {}, o);
  }

  agentsExcellence(p?: ExcellenceParams, o?: { timeoutMs?: number }): Promise<ExcellenceBrief> {
    return this.runAgent("excellence", p ?? {}, o);
  }

  async agentsWhyPeek(p: WhyParams): Promise<WhyPeek> {
    const raw = await ipcOf(this).call("agents.whyPeek", {
      ref: p.ref,
      ...(p.line === undefined ? {} : { line: p.line }),
    });
    return validateWhyPeek("agents.whyPeek", raw);
  }
}
