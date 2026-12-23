// Type-only module: NO executable runtime logic, so it emits no `SF:` lcov record and never shows
// up in coverage at all. Adding runtime logic here would therefore ship it unmeasured and unnoticed
// — put runtime logic in a separate, covered module (see workflow-stream.ts).
import type { WorkflowRunParams, WorkflowRunResult } from "./workflows.js";

/**
 * Events emitted by NimbusClient.askStream() over its AsyncIterable surface.
 * Single discriminated union so the consumer can `switch (ev.type)`.
 */
export type StreamEvent =
  | { readonly type: "token"; readonly text: string }
  | {
      readonly type: "subTaskProgress";
      readonly subTaskId: string;
      readonly status: string;
      readonly progress?: number;
    }
  /**
   * This answer is paused on an approval. A cue to show: the same request also reaches
   * `subscribeHitl`, so answer it from one place only. Needs a Gateway whose `consent.request`
   * names its stream; an older one asks through `subscribeHitl` alone.
   */
  | {
      readonly type: "hitlBatch";
      readonly requestId: string;
      readonly prompt: string;
      readonly details?: unknown;
    }
  | { readonly type: "done"; readonly reply: string; readonly sessionId: string }
  | { readonly type: "error"; readonly code: string; readonly message: string };

export type AskStreamOptions = {
  sessionId?: string;
  agent?: string;
  signal?: AbortSignal;
  /**
   * Timeout for the `engine.askStream` start acknowledgement only, overriding the
   * connection's `requestTimeoutMs` (`0` disables it). Tokens arrive as notifications
   * and are never timed: a long answer is not cut off by this.
   */
  timeoutMs?: number;
};

/**
 * Returned from NimbusClient.askStream(). Iterate to consume events;
 * call cancel() to terminate the stream early.
 */
export type AskStreamHandle = AsyncIterable<StreamEvent> & {
  readonly streamId: string;
  cancel(): Promise<void>;
};

/**
 * Parameters for NimbusClient.workflowRunStream(). Same as WorkflowRunParams
 * minus `stream`, which the handle always sets — asking for the stream and then
 * disabling it is not a state worth representing.
 */
export type WorkflowRunStreamParams = Omit<WorkflowRunParams, "stream">;

/**
 * Events emitted by NimbusClient.workflowRunStream() over its AsyncIterable
 * surface. `done` carries the same value `workflowRun()` would have resolved to,
 * so a caller can render progress and still get the final result.
 */
export type WorkflowRunEvent =
  | { readonly type: "chunk"; readonly text: string }
  | { readonly type: "done"; readonly result: WorkflowRunResult }
  | { readonly type: "error"; readonly message: string };

/**
 * Returned from NimbusClient.workflowRunStream().
 *
 * `result` rejects on a failed run exactly as `workflowRun()` does; the iterator
 * reports the same failure as a terminal `error` event instead. Consume one or the
 * other — awaiting `result` without a `catch` while only iterating will surface an
 * unhandled rejection.
 */
export type WorkflowRunStreamHandle = AsyncIterable<WorkflowRunEvent> & {
  readonly result: Promise<WorkflowRunResult>;
  /**
   * The correlation id this handle minted and sent with `workflow.run`. Known
   * synchronously (unlike `AskStreamHandle.streamId`, which is empty until the
   * gateway answers), because for workflows the CLIENT chooses the id.
   */
  readonly streamId: string;
  /**
   * Ask the gateway to cancel this run.
   *
   * TAKES EFFECT AT THE NEXT STEP BOUNDARY — the step in flight runs to
   * completion, so a run whose current step is a long model call will not stop
   * early. Do not present this as immediate cancellation.
   *
   * Deliberately does NOT close the stream: the run keeps emitting until it
   * stops, then settles with `status: "cancelled"`. Closing here would discard
   * that terminal result, which is the only confirmation the cancel worked.
   * Break out of the `for await` as well if you want to stop listening.
   *
   * Resolves `{ cancelled: false }` when no live run held the id — including
   * against a gateway with no `workflow.cancel` at all, where the run simply
   * carries on.
   */
  cancel(): Promise<{ cancelled: boolean }>;
};

/**
 * HITL request payload delivered via NimbusClient.subscribeHitl().
 * Independent of any stream — used for background workflow / watcher HITL.
 */
export type HitlRequest = {
  readonly requestId: string;
  readonly prompt: string;
  readonly details?: unknown;
  /** The `askStream` run this request interrupts; absent for any other call and from an older Gateway. */
  readonly streamId?: string;
  /** The Gateway's action type for the pending action (a `consent.request` field); absent when it named none. */
  readonly actionType?: string;
  /**
   * Present only on a type-to-confirm request (a Wave 4 connector write): the exact text the owner
   * must TYPE. Answer with `consentRespond({ requestId, approved: true, typed })`.
   */
  readonly confirmText?: string;
};
