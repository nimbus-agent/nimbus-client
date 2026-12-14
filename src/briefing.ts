/**
 * The `briefing.*` namespace (Nimbus Phase 10 morning briefing): the stored briefing runs, the
 * schedule and the deadline scan. Only the four reads are typed; `briefing.runNow` (CLI only, it
 * composes a briefing and may raise a desktop toast) is deliberately not exposed. Read-only, from
 * the local index and the briefing store: no model is reached and nothing is written. The whole
 * namespace is refused over the LAN, since a briefing restates the owner's PRs, incidents, mail
 * subjects, calendar and on-call.
 *
 * Source: `packages/gateway/src/ipc/briefing-rpc.ts`, with the shapes in
 * `briefing/briefing-store.ts` and `briefing/briefing-runtime.ts`. A `briefingGet` for an unknown
 * id is refused (`ERR_BRIEFING_NOT_FOUND`, -32602) rather than answered `null`.
 */

import { arr, bool, nullableNum, nullableStr, num, record, str, strArr } from "./validate.js";

/** What fired the run. An unknown value is kept as its string. */
export type BriefingFiredBy = "schedule" | "manual";

/** The run's outcome. An unknown value is kept as its string. */
export type BriefingRunStatus = "ok" | "skipped" | "failed";

/** How the desktop toast went. An unknown value is kept as its string. */
export type BriefingToastOutcome =
  | "delivered"
  | "not_delivering"
  | "rate_limited"
  | "unavailable"
  | "failed"
  | "demo";

/** Per-section counts behind a run's headline. */
export type BriefingCounts = {
  meetings: number;
  onCallShifts: number;
  incidents: number;
  reviews: number;
  /** Overdue plus due today. */
  ticketsDue: number;
  unreadMail: number;
  unreadChat: number;
  staleFlags: number;
};

/** One briefing run, without its Markdown. Unknown keys pass through. */
export type BriefingRunSummary = {
  id: string;
  firedAt: number;
  firedBy: BriefingFiredBy | (string & {});
  status: BriefingRunStatus | (string & {});
  headline: string;
  /** `null` for a run that stored no counts. */
  counts: BriefingCounts | null;
  toastOutcome: BriefingToastOutcome | (string & {}) | null;
  slotAt: number | null;
  errorMsg: string | null;
};

/** {@link BriefingRunSummary} plus the rendered Markdown (`null` when the run stored none). */
export type BriefingRun = BriefingRunSummary & { markdown: string | null };

/** Parameters for {@link NimbusClient.briefingList}. */
export type BriefingListParams = {
  /** An integer 1 to 100; the gateway defaults to 20. */
  limit?: number;
};

/** Result of {@link NimbusClient.briefingLatest}: `run` is `null` when no run succeeded yet. */
export type BriefingLatestResult = { run: BriefingRun | null };

/** Result of {@link NimbusClient.briefingList}: newest first, without Markdown. */
export type BriefingListResult = { runs: BriefingRunSummary[] };

/** Result of {@link NimbusClient.briefingGet}. */
export type BriefingGetResult = { run: BriefingRun };

/** One service behind a briefing section. */
export type BriefingSourceService = {
  id: string;
  connected: boolean;
  lastSyncMs: number | null;
};

/** The services feeding one briefing section. */
export type BriefingSourceStatus = {
  /** A section id such as `calendar` or `oncall`; an unknown one is kept. */
  section: string;
  services: BriefingSourceService[];
};

/** The deadline scan's configuration and last pass. */
export type BriefingDeadlines = {
  enabled: boolean;
  leadHours: number;
  quietHours: number;
  lastScanMs: number | null;
  lastCandidateCount: number | null;
  lastNoticeCount: number | null;
};

/** Result of {@link NimbusClient.briefingStatus}. Unknown keys pass through. */
export type BriefingStatusResult = {
  enabled: boolean;
  schedule: string;
  tz: string;
  sections: string[];
  retentionDays: number;
  nextFireMs: number | null;
  lastRun: BriefingRunSummary | null;
  deadlines: BriefingDeadlines;
  sources: BriefingSourceStatus[];
  toastDelivers: boolean;
  demo: boolean;
};

/** The wire object for `briefing.list`: an absent `limit` is omitted. */
export function briefingListWireParams(params: BriefingListParams): Record<string, unknown> {
  return params.limit === undefined ? {} : { limit: params.limit };
}

function counts(method: string, v: unknown): BriefingCounts | null {
  if (v === null) return null;
  const o = record(method, v);
  return {
    ...o,
    meetings: num(method, o, "meetings"),
    onCallShifts: num(method, o, "onCallShifts"),
    incidents: num(method, o, "incidents"),
    reviews: num(method, o, "reviews"),
    ticketsDue: num(method, o, "ticketsDue"),
    unreadMail: num(method, o, "unreadMail"),
    unreadChat: num(method, o, "unreadChat"),
    staleFlags: num(method, o, "staleFlags"),
  };
}

function summary(method: string, v: unknown): BriefingRunSummary {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    firedAt: num(method, o, "firedAt"),
    firedBy: str(method, o, "firedBy"),
    status: str(method, o, "status"),
    headline: str(method, o, "headline"),
    counts: counts(method, o["counts"]),
    toastOutcome: nullableStr(method, o, "toastOutcome"),
    slotAt: nullableNum(method, o, "slotAt"),
    errorMsg: nullableStr(method, o, "errorMsg"),
  };
}

function run(method: string, v: unknown): BriefingRun {
  const o = record(method, v);
  return { ...summary(method, o), markdown: nullableStr(method, o, "markdown") };
}

export function validateBriefingLatest(method: string, v: unknown): BriefingLatestResult {
  const o = record(method, v);
  return { ...o, run: o["run"] === null ? null : run(method, o["run"]) };
}

export function validateBriefingList(method: string, v: unknown): BriefingListResult {
  const o = record(method, v);
  return { ...o, runs: arr(method, o["runs"]).map((r) => summary(method, r)) };
}

export function validateBriefingGet(method: string, v: unknown): BriefingGetResult {
  const o = record(method, v);
  return { ...o, run: run(method, o["run"]) };
}

export function validateBriefingStatus(method: string, v: unknown): BriefingStatusResult {
  const o = record(method, v);
  const d = record(method, o["deadlines"]);
  return {
    ...o,
    enabled: bool(method, o, "enabled"),
    schedule: str(method, o, "schedule"),
    tz: str(method, o, "tz"),
    sections: strArr(method, o, "sections"),
    retentionDays: num(method, o, "retentionDays"),
    nextFireMs: nullableNum(method, o, "nextFireMs"),
    lastRun: o["lastRun"] === null ? null : summary(method, o["lastRun"]),
    deadlines: {
      ...d,
      enabled: bool(method, d, "enabled"),
      leadHours: num(method, d, "leadHours"),
      quietHours: num(method, d, "quietHours"),
      lastScanMs: nullableNum(method, d, "lastScanMs"),
      lastCandidateCount: nullableNum(method, d, "lastCandidateCount"),
      lastNoticeCount: nullableNum(method, d, "lastNoticeCount"),
    },
    sources: arr(method, o["sources"]).map((s) => {
      const r = record(method, s);
      return {
        ...r,
        section: str(method, r, "section"),
        services: arr(method, r["services"]).map((x) => {
          const sv = record(method, x);
          return {
            ...sv,
            id: str(method, sv, "id"),
            connected: bool(method, sv, "connected"),
            lastSyncMs: nullableNum(method, sv, "lastSyncMs"),
          };
        }),
      };
    }),
    toastDelivers: bool(method, o, "toastDelivers"),
    demo: bool(method, o, "demo"),
  };
}
