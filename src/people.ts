/**
 * The `people.*` namespace (Nimbus Phase 8 people index): the person records the gateway links
 * across services. Only `people.get` is typed here. Read-only, from the local index: no model is
 * reached and nothing is written.
 *
 * Source: `packages/gateway/src/ipc/people-rpc.ts` (`rpcPeopleGet`, `personToJson`) and
 * `people/person-types.ts`. Unlike the other namespaces, an unknown id is not wrapped: the reply
 * is a bare `null`.
 */

import { bool, nullableStr, num, record, str } from "./validate.js";

/** One person record. Unknown keys pass through. */
export type PersonView = {
  id: string;
  displayName: string | null;
  canonicalEmail: string | null;
  githubLogin: string | null;
  gitlabLogin: string | null;
  slackHandle: string | null;
  linearMemberId: string | null;
  jiraAccountId: string | null;
  notionUserId: string | null;
  bitbucketUuid: string | null;
  microsoftUserId: string | null;
  discordUserId: string | null;
  /** Whether identities from more than one service have been linked to this person. */
  linked: boolean;
  /** Connector metadata; its shape depends on the services. `{}` when none. */
  metadata: Record<string, unknown>;
  /** How many indexed items this person authored. */
  itemCount: number;
};

/** Result of {@link NimbusClient.peopleGet}: `null` when no person has the id. */
export type PeopleGetResult = PersonView | null;

export function validatePeopleGet(method: string, v: unknown): PeopleGetResult {
  if (v === null) return null;
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    displayName: nullableStr(method, o, "displayName"),
    canonicalEmail: nullableStr(method, o, "canonicalEmail"),
    githubLogin: nullableStr(method, o, "githubLogin"),
    gitlabLogin: nullableStr(method, o, "gitlabLogin"),
    slackHandle: nullableStr(method, o, "slackHandle"),
    linearMemberId: nullableStr(method, o, "linearMemberId"),
    jiraAccountId: nullableStr(method, o, "jiraAccountId"),
    notionUserId: nullableStr(method, o, "notionUserId"),
    bitbucketUuid: nullableStr(method, o, "bitbucketUuid"),
    microsoftUserId: nullableStr(method, o, "microsoftUserId"),
    discordUserId: nullableStr(method, o, "discordUserId"),
    linked: bool(method, o, "linked"),
    metadata: record(method, o["metadata"]),
    itemCount: num(method, o, "itemCount"),
  };
}
