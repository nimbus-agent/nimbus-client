/**
 * The `tour.*` namespace (Nimbus `nimbus wow`): a guided tour of the local index across a handful
 * of the read-only agents. Only `tour.plan` is typed. It writes nothing and reaches no model, but
 * it **may run `git config`** (a local subprocess) while resolving who "me" is for the `standup`
 * step. The gateway refuses the whole namespace over the LAN.
 *
 * Source: `packages/gateway/src/ipc/tour-rpc.ts` and `agents/_lib/tour-types.ts`.
 */

import { arr, num, record, str, strArr } from "./validate.js";

/** A step's agent. An unknown kind is kept as its string. */
export type TourStepKind = "why" | "owners" | "oncall" | "standup" | "decisions" | "glossary";

/** Parameters for {@link NimbusClient.tourPlan}. */
export type TourPlanParams = {
  /** An integer 1 to 6; the gateway defaults to 3 and refuses (never clamps) a value outside. */
  steps?: number;
};

/** Per-call options for {@link NimbusClient.tourPlan}. */
export type TourPlanOptions = {
  /** Overrides the connection's request timeout for this call; `0` disables it. */
  timeoutMs?: number;
};

/** One step of the tour. Unknown keys pass through. */
export type TourStep = {
  kind: TourStepKind | (string & {});
  title: string;
  /** For display; may carry `--demo`. */
  command: string;
  /** The clean subcommand argv. Never contains `--demo`. */
  args: string[];
  reason: string;
};

/** A step the gateway left out, and why. */
export type TourSkip = { kind: TourStepKind | (string & {}); reason: string };

/** Result of {@link NimbusClient.tourPlan}. Unknown keys pass through. */
export type TourPlanResult = {
  steps: TourStep[];
  /** Further steps beyond the ones asked for. */
  more: TourStep[];
  skipped: TourSkip[];
  /** The plan's time (ms since epoch). */
  t0: number;
};

/** The wire object for `tour.plan`: an absent `steps` is omitted. */
export function tourPlanWireParams(params: TourPlanParams): Record<string, unknown> {
  return params.steps === undefined ? {} : { steps: params.steps };
}

function step(method: string, v: unknown): TourStep {
  const o = record(method, v);
  return {
    ...o,
    kind: str(method, o, "kind"),
    title: str(method, o, "title"),
    command: str(method, o, "command"),
    args: strArr(method, o, "args"),
    reason: str(method, o, "reason"),
  };
}

export function validateTourPlan(method: string, v: unknown): TourPlanResult {
  const o = record(method, v);
  return {
    ...o,
    steps: arr(method, o["steps"]).map((s) => step(method, s)),
    more: arr(method, o["more"]).map((s) => step(method, s)),
    skipped: arr(method, o["skipped"]).map((s) => {
      const r = record(method, s);
      return { ...r, kind: str(method, r, "kind"), reason: str(method, r, "reason") };
    }),
    t0: num(method, o, "t0"),
  };
}
