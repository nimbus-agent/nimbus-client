/** Types for saved workflows (`workflow.*`). */

/**
 * A saved workflow, as returned by {@link NimbusClient.workflowList}. Mirrors
 * the Gateway's raw `workflow` row verbatim (snake_case `steps_json` /
 * `created_at` / `updated_at` — the Gateway does not camelCase this response).
 */
export type WorkflowRow = {
  id: string;
  name: string;
  description: string | null;
  steps_json: string;
  created_at: number;
  updated_at: number;
  /**
   * The cron expression when the workflow runs on a schedule, else `null`. Absent from a gateway
   * whose schema predates schedules.
   */
  schedule?: string | null;
  /** The schedule's IANA zone, or `null`; absent alongside `schedule`. */
  schedule_tz?: string | null;
};

/** Result of {@link NimbusClient.workflowList}. */
export type WorkflowListResult = { workflows: WorkflowRow[] };

/**
 * One scheduled workflow, from {@link NimbusClient.workflowScheduleList}. Mirrors the Gateway's
 * `ScheduleListEntry` (`automation/workflow-schedule-view.ts`). Times are epoch milliseconds.
 */
export type WorkflowScheduleEntry = {
  name: string;
  /** The cron expression, as saved. */
  schedule: string;
  /** The IANA zone the expression is read in. */
  timezone: string;
  nextFireAt: number | null;
  lastFireAt: number | null;
  /** The newest run's status (skipped runs left out), or `null` before the first run. */
  lastRunStatus: string | null;
  /** A run stopped waiting for the owner's approval: `nimbus workflow resume <id>` continues it. */
  blockedRunId: string | null;
  /** That run's waiting step, by label (or `step-N`). */
  blockedStepLabel: string | null;
};

/** Result of {@link NimbusClient.workflowScheduleList}. Unknown keys pass through. */
export type WorkflowScheduleListResult = { schedules: WorkflowScheduleEntry[] };

/** Parameters for {@link NimbusClient.workflowSave}. Upserts by `name`. */
export type WorkflowSaveParams = {
  name: string;
  description?: string | null;
  /** Serialized step DAG. The Gateway does not parse it at save time. */
  stepsJson: string;
};

/** Parameters for {@link NimbusClient.workflowDelete}. */
export type WorkflowDeleteParams = { name: string };

/**
 * One historical workflow run, as returned by {@link NimbusClient.workflowListRuns}.
 * Mirrors the Gateway's `WorkflowRunHistoryRow` (`automation/workflow-run-history.ts`).
 */
export type WorkflowRunHistoryRow = {
  id: string;
  startedAt: number;
  finishedAt: number | null;
  durationMs: number | null;
  status: string;
  errorMsg: string | null;
  dryRun: boolean;
  paramsOverrideJson: string | null;
  triggeredBy: string;
};

/** Parameters for {@link NimbusClient.workflowListRuns}. */
export type WorkflowListRunsParams = {
  workflowName: string;
  /** The Gateway clamps to 1..500. */
  limit: number;
};

/** Result of {@link NimbusClient.workflowListRuns}. */
export type WorkflowListRunsResult = { runs: WorkflowRunHistoryRow[] };

/** One step's outcome within a {@link WorkflowRunResult}. */
export type WorkflowStepResult = {
  label?: string;
  status: string;
  output?: string;
  error?: string;
};

/**
 * Result of {@link NimbusClient.workflowRun}. Mirrors the resolved value of
 * the Gateway's `WorkflowRunHandler` (`ipc/workflow-invoke.ts`).
 */
export type WorkflowRunResult = {
  runId: string;
  /**
   * The run's terminal status — one of `"preview"` (dry run), `"done"`,
   * `"error"` or `"cancelled"`. Typed as a plain `string` because the Gateway
   * does not constrain it to a union; treat an unrecognised value as unknown
   * rather than assuming one of the four.
   *
   * This is the ONLY way to tell a cancelled run from a short run that ran to
   * completion — an IPC caller cannot read the Gateway's `workflow_run` table.
   *
   * OPTIONAL because Gateways predating `workflow.cancel` never send it.
   * `undefined` therefore means "this Gateway does not report a terminal
   * status", NOT "the run had none".
   */
  status?: string;
  dryRun: boolean;
  stepResults: WorkflowStepResult[];
};

/** Parameters for {@link NimbusClient.workflowCancel}. */
export type WorkflowCancelParams = {
  /**
   * The id passed as {@link WorkflowRunParams.streamId}, or a
   * {@link WorkflowRunStreamHandle}'s `streamId`.
   */
  streamId: string;
};

/** Result of {@link NimbusClient.workflowCancel}. */
export type WorkflowCancelResult = {
  /**
   * `false` means no live run *of this connection's client* held that id — an
   * unknown id, a run that already finished, or another client's run. It does
   * NOT distinguish those cases.
   */
  cancelled: boolean;
};

/**
 * Parameters for {@link NimbusClient.workflowRun}. An ORDINARY promise call —
 * NOT a stream: `workflow.run` awaits the whole run server-side and resolves
 * with the final result (unlike `askStream`, which returns a `streamId`
 * immediately and streams tokens as notifications). Passing `stream: true`
 * additionally makes the Gateway emit `agent.chunk` notifications
 * (`{ text: string }` — the same plumbing `agent.invoke`'s `stream` option
 * uses) while the run executes, but this method ignores them and still resolves
 * once with the final result. To consume them use
 * {@link NimbusClientLike.workflowRunStream}, which sets the flag itself.
 */
export type WorkflowRunParams = {
  name: string;
  triggeredBy?: string;
  dryRun?: boolean;
  stream?: boolean;
  sessionId?: string;
  agent?: string;
  /** Per-step param overrides, keyed by step label. */
  paramsOverride?: Record<string, Record<string, unknown>>;
  /**
   * Correlation id, chosen by YOU rather than the Gateway — `workflow.run`
   * resolves only when the run finishes, so a server-minted id could never
   * arrive in time to be useful. Supplying one makes every `agent.chunk` for
   * this run carry it, and makes the run cancellable via
   * {@link NimbusClient.workflowCancel}.
   *
   * Scoped to this connection's client: two clients may use the same id
   * without colliding, and one client can never cancel another's run. Reusing
   * an id that is still live for YOUR client is rejected `-32602`, so mint a
   * fresh one per run (a UUID — not a constant).
   *
   * Ignored by Gateways that predate the feature, which simply keep sending
   * untagged chunks.
   */
  streamId?: string;
};
