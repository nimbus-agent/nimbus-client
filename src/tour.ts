/**
 * The `tour.*` namespace (Nimbus `nimbus wow`): a guided tour of the local index across a handful
 * of the read-only agents. Only `tour.plan` is typed. It writes nothing and reaches no model, but
 * it **may run `git config`** (a local subprocess) while resolving who "me" is for the `standup`
 * step. The gateway refuses the whole namespace over the LAN.
 *
 * Source: `packages/gateway/src/ipc/tour-rpc.ts` and `agents/_lib/tour-types.ts`.
 */

import type { CallOptions } from "./ipc-transport.js";
import { arr, num, record, str, strArr } from "./validate.js";

/** A step's agent. An unknown kind is kept as its string. */
export type TourStepKind = "why" | "owners" | "oncall" | "standup" | "decisions" | "glossary";

/** Parameters for {@link NimbusClient.tourPlan}. */
export type TourPlanParams = {
  /** An integer 1 to 6; the gateway defaults to 3 and refuses (never clamps) a value outside. */
  steps?: number;
  /**
   * An absolute folder (on Windows a drive or UNC path) to aim the tour at — typically the editor's
   * open folder. It scopes the two steps that are about code: `why` picks a symbol inside it and
   * `owners` ranks owners of its paths (the folder itself excluded). The other steps stay
   * index-wide. It must lie inside, or contain, one of the Gateway's configured roots; otherwise the
   * Gateway refuses with `-32602` and `data.code` {@link TOUR_ROOT_NOT_CONFIGURED}. Gateway 12.14.0
   * or later; an older Gateway ignores it and plans the whole-index tour, which its result shows by
   * carrying no `root`.
   */
  root?: string;
};

/** `data.code` of `tour.plan`'s refusal of a `root` that matches no configured root. */
export const TOUR_ROOT_NOT_CONFIGURED = "ERR_TOUR_ROOT_NOT_CONFIGURED";

/** Per-call options for {@link NimbusClient.tourPlan}. */
export type TourPlanOptions = CallOptions;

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
  /**
   * The normalised folder the `why` and `owners` steps were scoped to. Present only when a
   * `root` was sent and the plan honoured it: absent, every step is about the whole index.
   */
  root?: string;
};

/** The wire object for `tour.plan`: an absent `steps` or `root` is omitted. */
export function tourPlanWireParams(params: TourPlanParams): Record<string, unknown> {
  return {
    ...(params.steps === undefined ? {} : { steps: params.steps }),
    ...(params.root === undefined ? {} : { root: params.root }),
  };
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
    ...(o["root"] === undefined ? {} : { root: str(method, o, "root") }),
  };
}
