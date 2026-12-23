/**
 * Which agent answered an `agent.invoke`, reported when the call named a non-blank `agent`
 * (Gateway 12.12.0 or later).
 *
 * Source: `packages/gateway/src/engine/agent-choice.ts`.
 */

/** Unknown keys pass through. */
export type AgentChoice = {
  /** The name the call asked for, as sent. */
  requested: string;
  /** The agent that answered: `nimbus`, `devops`, `research`, or a newer one. */
  answeredBy: string;
  /** `false` when the gateway has no agent of that name, and its default answered. */
  known: boolean;
};
