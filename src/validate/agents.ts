/** Guards for asking the agent and for the built-in agents' replies. */

import type { WhyPeek } from "@nimbus-dev/sdk";
import type { AgentChoice } from "../agent-choice.js";
import {
  bool,
  IpcResponseError,
  isRecord,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
} from "./readers.js";

const isAgentChoice = (v: unknown): v is AgentChoice =>
  isRecord(v) &&
  typeof v["requested"] === "string" &&
  typeof v["answeredBy"] === "string" &&
  typeof v["known"] === "boolean";

/**
 * Result of `agent.invoke`. A malformed `agentChoice` is left out rather than thrown on: it is a
 * label about the answer, and throwing would lose the answer itself.
 */
export function validateAgentInvoke(
  method: string,
  v: unknown,
): { reply?: string; agentChoice?: AgentChoice } & Record<string, unknown> {
  const o = record(method, v);
  if (o["reply"] !== undefined && typeof o["reply"] !== "string") {
    throw new IpcResponseError(method, `"reply" must be a string when present`);
  }
  const { agentChoice, ...rest } = o;
  // Rebuilt from the checked values, so the type holds without a cast.
  const reply = o["reply"];
  return {
    ...rest,
    ...(typeof reply === "string" ? { reply } : {}),
    ...(isAgentChoice(agentChoice) ? { agentChoice } : {}),
  };
}

/** `{ sessionId: string }` — the synchronous return of every `agents.*` method. */
export function validateAgentSession(method: string, v: unknown): { sessionId: string } {
  const o = record(method, v);
  return { sessionId: str(method, o, "sessionId") };
}

/** Result of `agents.whyPeek` — a synchronous one-line "why" answer, not a brief. */
export function validateWhyPeek(method: string, v: unknown): WhyPeek {
  const o = record(method, v);
  const subjRaw = o["subject"];
  const subject =
    subjRaw === null || subjRaw === undefined
      ? null
      : (() => {
          const s = record(method, subjRaw);
          return {
            repoRoot: str(method, s, "repoRoot"),
            filePath: str(method, s, "filePath"),
            lineNo: num(method, s, "lineNo"),
          };
        })();
  const prRaw = o["pr"];
  const pr =
    prRaw === null || prRaw === undefined
      ? null
      : (() => {
          const p = record(method, prRaw);
          return {
            number: nullableNum(method, p, "number"),
            title: str(method, p, "title"),
            url: nullableStr(method, p, "url"),
          };
        })();
  const tRaw = o["ticket"];
  const ticket =
    tRaw === null || tRaw === undefined
      ? null
      : (() => {
          const t = record(method, tRaw);
          return {
            key: str(method, t, "key"),
            title: str(method, t, "title"),
            url: nullableStr(method, t, "url"),
          };
        })();
  return {
    subject,
    author: nullableStr(method, o, "author"),
    authorEmail: nullableStr(method, o, "authorEmail"),
    commitSha: nullableStr(method, o, "commitSha"),
    committedAt: nullableNum(method, o, "committedAt"),
    commitSubject: nullableStr(method, o, "commitSubject"),
    pr,
    ticket,
    hasMore: bool(method, o, "hasMore"),
  };
}
