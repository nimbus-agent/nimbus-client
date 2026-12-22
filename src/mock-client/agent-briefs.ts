/**
 * The mock's side of `../nimbus-client/agent-briefs.ts`.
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
import type {
  AgentBriefEvent,
  CatchupParams,
  ChangelogParams,
  ConflictsParams,
  DecisionsParams,
  ExcellenceParams,
  ExpertParams,
  GhostParams,
  GlossaryParams,
  HuddleParams,
  ImpactParams,
  JanitorParams,
  NegotiateParams,
  OncallParams,
  OwnershipParams,
  PreflightParams,
  PremortemParams,
  StandupParams,
  SupportedAgentName,
  WhyParams,
} from "../agents.js";
import { MockConversation } from "./conversation.js";
import { fixturesOf } from "./core.js";

export class MockAgentBrief extends MockConversation {
  private brief<A extends SupportedAgentName>(agent: A): Promise<BriefFor<A>> {
    const fixture = fixturesOf(this).agentBriefs?.[agent];
    if (fixture === undefined) {
      return Promise.reject(new Error(`MockClient: no agentBriefs.${agent} fixture configured`));
    }
    return Promise.resolve(fixture as BriefFor<A>);
  }

  subscribeAgentBrief<A extends SupportedAgentName>(
    _agent: A,
    _handler: (ev: AgentBriefEvent<A>) => void,
  ): { dispose(): void } {
    return { dispose: () => {} };
  }

  async agentsExpert(_p: ExpertParams, _o?: { timeoutMs?: number }): Promise<ExpertBrief> {
    return this.brief("expert");
  }

  async agentsImpact(_p: ImpactParams, _o?: { timeoutMs?: number }): Promise<ImpactBrief> {
    return this.brief("impact");
  }

  async agentsCatchup(_p?: CatchupParams, _o?: { timeoutMs?: number }): Promise<CatchupBrief> {
    return this.brief("catchup");
  }

  async agentsGhost(_p: GhostParams, _o?: { timeoutMs?: number }): Promise<GhostBrief> {
    return this.brief("ghost");
  }

  async agentsConflicts(_p: ConflictsParams, _o?: { timeoutMs?: number }): Promise<ConflictBrief> {
    return this.brief("conflicts");
  }

  async agentsHuddle(_p?: HuddleParams, _o?: { timeoutMs?: number }): Promise<HuddleBrief> {
    return this.brief("huddle");
  }

  async agentsJanitor(_p: JanitorParams, _o?: { timeoutMs?: number }): Promise<JanitorBrief> {
    return this.brief("janitor");
  }

  async agentsPreflight(_p: PreflightParams, _o?: { timeoutMs?: number }): Promise<PreflightBrief> {
    return this.brief("preflight");
  }

  async agentsWhy(_p: WhyParams, _o?: { timeoutMs?: number }): Promise<WhyBrief> {
    return this.brief("why");
  }

  async agentsOwnership(
    _p?: OwnershipParams,
    _o?: { timeoutMs?: number },
  ): Promise<OwnershipBrief> {
    return this.brief("ownership");
  }

  async agentsDecisions(
    _p?: DecisionsParams,
    _o?: { timeoutMs?: number },
  ): Promise<DecisionsBrief> {
    return this.brief("decisions");
  }

  async agentsGlossary(_p?: GlossaryParams, _o?: { timeoutMs?: number }): Promise<GlossaryBrief> {
    return this.brief("glossary");
  }

  async agentsChangelog(
    _p?: ChangelogParams,
    _o?: { timeoutMs?: number },
  ): Promise<ChangelogBrief> {
    return this.brief("changelog");
  }

  async agentsPremortem(_p: PremortemParams, _o?: { timeoutMs?: number }): Promise<PremortemBrief> {
    return this.brief("premortem");
  }

  async agentsOncall(_p?: OncallParams, _o?: { timeoutMs?: number }): Promise<OncallBrief> {
    return this.brief("oncall");
  }

  async agentsStandup(_p?: StandupParams, _o?: { timeoutMs?: number }): Promise<StandupBrief> {
    return this.brief("standup");
  }

  async agentsNegotiate(
    _p?: NegotiateParams,
    _o?: { timeoutMs?: number },
  ): Promise<NegotiateBrief> {
    return this.brief("negotiate");
  }

  async agentsExcellence(
    _p?: ExcellenceParams,
    _o?: { timeoutMs?: number },
  ): Promise<ExcellenceBrief> {
    return this.brief("excellence");
  }

  agentsWhyPeek(_p: WhyParams): Promise<WhyPeek> {
    const { whyPeek } = fixturesOf(this);
    if (whyPeek === undefined) {
      return Promise.reject(new Error("MockClient: no whyPeek fixture configured"));
    }
    return Promise.resolve(whyPeek);
  }
}
