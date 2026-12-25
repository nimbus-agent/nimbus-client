/**
 * Actions that run for the owner: workflows, standing approval rules and proposed actions.
 */

import {
  APPROVALS_CHANGED_METHOD,
  type ApprovalsChanged,
  type ApprovalsGetResult,
  type ApprovalsListResult,
  readApprovalsChanged,
  validateApprovalsGet,
  validateApprovalsList,
} from "../approvals.js";
import type { NimbusClient } from "../nimbus-client.js";
import {
  type StandingFiresParams,
  type StandingFiresResult,
  type StandingListResult,
  type StandingShowResult,
  type StandingSuggestionsResult,
  standingFiresWireParams,
  validateStandingFires,
  validateStandingList,
  validateStandingShow,
  validateStandingSuggestions,
} from "../standing.js";
import type { WorkflowRunStreamHandle, WorkflowRunStreamParams } from "../stream-events.js";
import {
  validateOk,
  validateWorkflowCancel,
  validateWorkflowList,
  validateWorkflowListRuns,
  validateWorkflowRun,
  validateWorkflowSave,
  validateWorkflowScheduleList,
} from "../validate.js";
import {
  validateWatcherHistory,
  validateWatcherList,
  type WatcherHistoryParams,
  type WatcherHistoryResult,
  type WatcherListResult,
  watcherHistoryWireParams,
} from "../watchers.js";
import {
  createWorkflowRunStream,
  WORKFLOW_RUN_CALL_OPTIONS,
  workflowRunWireParams,
} from "../workflow-stream.js";
import type {
  WorkflowCancelParams,
  WorkflowCancelResult,
  WorkflowDeleteParams,
  WorkflowListResult,
  WorkflowListRunsParams,
  WorkflowListRunsResult,
  WorkflowRunParams,
  WorkflowRunResult,
  WorkflowSaveParams,
  WorkflowScheduleListResult,
} from "../workflows.js";
import { ipcOf } from "./core.js";
import { ObservabilityClient } from "./observability.js";
import { subscribeToNotifications } from "./subscribe.js";

export class AutomationClient extends ObservabilityClient {
  /**
   * The owner's queue of agent-proposed actions (`approvals.list`), oldest first, at most 200.
   * Needs a connection opened with `kind` `cli`, `ui` or `editor`: any other is refused with
   * `ERR_CAPTURE_FORBIDDEN_CLIENT`. **It writes:** before reading, the gateway expires every
   * proposal whose time has run out and writes an audit row for each. It reaches no model and runs
   * no proposal; approving or declining is not exposed here.
   */
  /**
   * Observe the queue changing (`approvals.changed`): the count and the earliest expiry, sent only to a
   * `cli`, `ui` or `editor` connection. Re-read with {@link approvalsList}. A malformed event is
   * dropped; an older Gateway never sends one.
   */
  subscribeApprovalsChanged(handler: (ev: ApprovalsChanged) => void): { dispose(): void } {
    return subscribeToNotifications(
      ipcOf(this),
      [[APPROVALS_CHANGED_METHOD, readApprovalsChanged]],
      handler,
    );
  }

  async approvalsList(): Promise<ApprovalsListResult> {
    const raw = await ipcOf(this).call("approvals.list", {});
    return validateApprovalsList("approvals.list", raw);
  }

  /**
   * One proposed action by id (`approvals.get`). Same declared-kind requirement and same expiry
   * sweep and audit write as {@link approvalsList}. An unknown id, or a capture that is not an
   * action, is refused (`ERR_CAPTURE_NOT_FOUND` / `ERR_CAPTURE_STATE`). The typed preview and the
   * target's current state are shown only when the owner approves, so they are not in the reply.
   */
  async approvalsGet(id: string): Promise<ApprovalsGetResult> {
    const raw = await ipcOf(this).call("approvals.get", { id });
    return validateApprovalsGet("approvals.get", raw);
  }

  /**
   * The owner's watchers (`watcher.list`), ordered by name, on and paused. Read-only, from the local
   * database: no model, no connector call, nothing written, and no declared kind is needed.
   * Creating, deleting, pausing and resuming a watcher are not exposed. Refused over the LAN.
   */
  async watcherList(): Promise<WatcherListResult> {
    return validateWatcherList("watcher.list", await ipcOf(this).call("watcher.list", {}));
  }

  /**
   * When one watcher fired (`watcher.listHistory`), newest first. An unknown id gives an empty list,
   * not an error. Throws a `RangeError`, sending nothing, for an empty id or a `limit` outside
   * 1 to 500.
   */
  async watcherHistory(params: WatcherHistoryParams): Promise<WatcherHistoryResult> {
    const raw = await ipcOf(this).call("watcher.listHistory", watcherHistoryWireParams(params));
    return validateWatcherHistory("watcher.listHistory", raw);
  }

  /**
   * The owner's standing approval rules (`standing.list`), each with its current state. Read-only,
   * from the local database: no model, no connector call, nothing written, and no declared kind is
   * needed. Creating, resuming, pausing and revoking a rule are not exposed. The namespace is
   * refused over the LAN.
   */
  async standingList(): Promise<StandingListResult> {
    const raw = await ipcOf(this).call("standing.list", {});
    return validateStandingList("standing.list", raw);
  }

  /**
   * One standing rule by id (`standing.show`). Read-only. An id that is not `sr_` plus 16 hex
   * digits is refused with `ERR_STANDING_BAD_ID`, and an unknown one with `ERR_STANDING_NOT_FOUND`.
   */
  async standingShow(id: string): Promise<StandingShowResult> {
    const raw = await ipcOf(this).call("standing.show", { id });
    return validateStandingShow("standing.show", raw);
  }

  /**
   * The times standing rules let an action run (`standing.fires`), oldest first: every rule's, or
   * one rule's with `id`. Each fire carries its audit row, or `null` when none names it. Read-only.
   * A malformed or unknown `id` is refused as in {@link standingShow}.
   */
  async standingFires(params: StandingFiresParams = {}): Promise<StandingFiresResult> {
    const raw = await ipcOf(this).call("standing.fires", standingFiresWireParams(params));
    return validateStandingFires("standing.fires", raw);
  }

  /**
   * The open suggestions to create a rule (`standing.suggestions`), learned from approvals the
   * owner keeps giving; one whose workflow changed since is left out. Read-only. A suggestion
   * never creates or widens a rule.
   */
  async standingSuggestions(): Promise<StandingSuggestionsResult> {
    const raw = await ipcOf(this).call("standing.suggestions", {});
    return validateStandingSuggestions("standing.suggestions", raw);
  }

  /** List every saved workflow (read-only). */
  async workflowList(): Promise<WorkflowListResult> {
    return validateWorkflowList("workflow.list", await ipcOf(this).call("workflow.list"));
  }

  /**
   * Every scheduled workflow (`workflow.scheduleList`, read-only): its expression and zone, next
   * and last fire, the newest run's status and, for a run stopped waiting for the owner, its id
   * and step (`nimbus workflow resume <id>` continues it). Setting or clearing a schedule is not
   * typed here.
   */
  async workflowScheduleList(): Promise<WorkflowScheduleListResult> {
    const raw = await ipcOf(this).call("workflow.scheduleList", {});
    return validateWorkflowScheduleList("workflow.scheduleList", raw);
  }

  /** Create or update (upsert by `name`) a saved workflow. */
  async workflowSave(params: WorkflowSaveParams): Promise<{ id: string }> {
    const raw = await ipcOf(this).call("workflow.save", {
      name: params.name,
      description: params.description,
      stepsJson: params.stepsJson,
    });
    return validateWorkflowSave("workflow.save", raw);
  }

  /** Delete a saved workflow by name. */
  async workflowDelete(params: WorkflowDeleteParams): Promise<{ ok: boolean }> {
    const raw = await ipcOf(this).call("workflow.delete", { name: params.name });
    return validateOk("workflow.delete", raw);
  }

  /** A workflow's historical run log, most recent first (read-only). */
  async workflowListRuns(params: WorkflowListRunsParams): Promise<WorkflowListRunsResult> {
    const raw = await ipcOf(this).call("workflow.listRuns", {
      workflowName: params.workflowName,
      limit: params.limit,
    });
    return validateWorkflowListRuns("workflow.listRuns", raw);
  }

  /**
   * Run a saved workflow to completion. An ORDINARY promise call — NOT a
   * stream; see {@link WorkflowRunParams} for the `stream` caveat.
   *
   * The connection's `requestTimeoutMs` does not apply, here or to
   * {@link NimbusClient.workflowRunStream}: a run may wait minutes for an approval. It rejects if
   * the connection is lost, and {@link NimbusClient.workflowCancel} ends it early.
   */
  async workflowRun(params: WorkflowRunParams): Promise<WorkflowRunResult> {
    const raw = await ipcOf(this).call(
      "workflow.run",
      workflowRunWireParams(params),
      WORKFLOW_RUN_CALL_OPTIONS,
    );
    return validateWorkflowRun("workflow.run", raw);
  }

  /**
   * Run a saved workflow and observe its per-step output as it happens.
   *
   * `stream: true` is set for you. Iterate for `chunk` events and a terminal
   * `done`/`error`, or just `await handle.result` for the same value
   * {@link NimbusClient.workflowRun} resolves.
   *
   * The handle mints its own `streamId` and filters `agent.chunk` by it, so
   * several runs — and a concurrent streaming `ask` — can share one connection.
   * Against a Gateway that predates chunk tagging the chunks arrive untagged
   * and the handle accepts them all, which restores the old one-at-a-time
   * caveat for that Gateway only. See {@link WorkflowRunStreamHandle}.
   */
  workflowRunStream(params: WorkflowRunStreamParams): WorkflowRunStreamHandle {
    return createWorkflowRunStream(ipcOf(this), params, validateWorkflowRun);
  }

  /**
   * Cancel a running workflow by the `streamId` it was started with.
   *
   * CANCELLATION TAKES EFFECT AT THE NEXT STEP BOUNDARY. The step already in
   * flight runs to completion, so a workflow whose current step is a long model
   * call will NOT stop early. The run then finalises with
   * {@link WorkflowRunResult.status} `"cancelled"`.
   *
   * Ids are scoped to this connection's client: one client can never cancel
   * another's run, and {@link NimbusClient.cancelStream} cannot reach a
   * workflow at all. `{ cancelled: false }` means no live run of yours held
   * that id.
   */
  async workflowCancel(params: WorkflowCancelParams): Promise<WorkflowCancelResult> {
    const raw = await ipcOf(this).call("workflow.cancel", { streamId: params.streamId });
    return validateWorkflowCancel("workflow.cancel", raw);
  }
}
