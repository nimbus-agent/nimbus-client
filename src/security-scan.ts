/**
 * The `security.*` namespace: a secret scan over the local index, run as a long-running gateway
 * job, and the handle that follows it (spec D4).
 *
 * Source: `packages/gateway/src/ipc/security-rpc.ts` (the methods, the result and the scan) and
 * `packages/gateway/src/ipc/_lib/long-running.ts` (the job, its id and its three events). The scan
 * reads every indexed item whose connector is not `metadata_only` (or one `service`'s), matches the
 * configured secret patterns, and **writes one audit row** (`security.scan_completed`) when it
 * finishes. No model is reached and nothing leaves the machine. The `security` namespace is
 * LAN-forbidden; it has no connection-kind gate.
 *
 * The gateway mints `jobId` itself and may finish the scan before the `{ jobId }` reply is read, and
 * its `security.scanProgress` / `scanDone` / `scanError` events are **broadcast** to every client.
 * So the handlers are registered before the call, buffer every event until the id is known, then
 * replay those carrying it and drop the rest; an event for another job never settles this one.
 */

import type { IPCClient } from "./ipc-transport.js";
import { trackNotificationWait } from "./nimbus-client/core.js";
import {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strictOptStr,
} from "./validate.js";

/** Parameters for {@link NimbusClient.securityScan}. */
export type SecurityScanParams = {
  /** Scan only this service's items. */
  service?: string;
  /**
   * `true` adds the extended pattern tier. The gateway honours only `true`: `false` or absent falls
   * back to `nimbus.toml`'s `[security]` setting, so the key is sent only when `true`.
   */
  extended?: boolean;
  /**
   * An absolute folder or file (on Windows a drive or UNC path): only indexed code inside it is
   * scanned. The gateway refuses a malformed one with `-32602`. Gateway 12.14.0 or later; an older
   * gateway **ignores it and scans everything**, which the outcome shows by carrying no `root`.
   */
  root?: string;
};

/**
 * The token that starts the message of `security.scan`'s `-32000` refusal while another scan of the
 * same index runs (gateway 12.14.0 or later).
 */
export const SECURITY_SCAN_RUNNING = "ERR_SECURITY_SCAN_RUNNING";

/** One `security.scanProgress` event. Unknown keys pass through. */
export type SecurityScanProgress = {
  jobId: string;
  scanned: number;
  /** Scannable items when the scan began. */
  total: number;
};

/** Options for {@link NimbusClient.securityScan}. */
export type SecurityScanOptions = {
  /**
   * Called for each progress event of this job (every 200 items, and once at the end). A throw
   * from it is swallowed, so it cannot break the event dispatch.
   */
  onProgress?: (progress: SecurityScanProgress) => void;
  /**
   * Bounds the `security.scan` start acknowledgement only (the `{ jobId }` reply), overriding the
   * connection's `requestTimeoutMs`; `0` disables it. The events that follow are never timed. Before
   * gateway 12.14.0 the scan runs synchronously, so that reply arrives only after the whole scan:
   * an unfiltered scan of a large index can outlast the default 30 s, after which the caller has
   * no `jobId` to cancel. Pass `service`, a larger `timeoutMs`, or both.
   */
  timeoutMs?: number;
};

/** Indexed blame for a code finding. */
export type SecurityFindingBlame = {
  commit_sha: string;
  author_name: string | null;
  author_email: string | null;
  author_time_ms: number | null;
};

/** One secret found in an indexed item. The match is redacted; unknown keys pass through. */
export type SecurityFinding = {
  item_id: string;
  service: string;
  type: string;
  title: string;
  pattern_name: string;
  /** An unknown category is kept as its string. */
  pattern_category: "api_key" | "private_key" | "token" | (string & {});
  match_redacted: string;
  match_offset: number;
  context_snippet: string;
  modified_at_ms: number;
  url: string | null;
  fingerprint: string;
  external_id: string;
  blame: SecurityFindingBlame | null;
  /**
   * The match's 1-based line in its file, or `null` when it has none (not a code item, or no known
   * excerpt start). Absent before gateway 12.14.0.
   */
  line?: number | null;
};

/** A connector whose items were not scanned because it indexes metadata only. */
export type SecuritySkippedConnector = {
  service: string;
  /** An unknown depth is kept as its string. */
  depth: "metadata_only" | (string & {});
};

/**
 * What `done` resolves: the `security.scanDone` payload, `{ jobId, durationMs, ...result }`, with
 * the result's snake_case fields as the gateway sends them. `cancelled` is `true` when the scan
 * stopped early and absent when it finished. Gateway 12.14.0 or later says which; for an older one
 * it is set when a {@link SecurityScanHandle.cancel} was answered `cancelled: true`. A cancelled scan
 * still resolves, with the items it scanned before it stopped.
 */
export type SecurityScanOutcome = {
  jobId: string;
  durationMs: number;
  scanned_at_ms: number;
  items_scanned: number;
  items_skipped_depth: number;
  findings_count: number;
  muted_count: number;
  findings: SecurityFinding[];
  skipped_connectors: SecuritySkippedConnector[];
  cancelled?: true;
  /** The folder the scan was limited to, normalised; absent when it covered the whole index. */
  root?: string;
};

/** A running (or already finished) scan. */
export type SecurityScanHandle = {
  /** The gateway-minted job id. */
  readonly jobId: string;
  /**
   * Resolves with the outcome on `security.scanDone`; rejects with {@link SecurityScanError} on
   * `security.scanError`, with the transport's error if the connection closes first, and with
   * `IpcResponseError` on a malformed final event. Before gateway 12.14.0, a cancel in flight when
   * the scan finishes is waited for first, so the `cancelled` mark is never missed.
   */
  readonly done: Promise<SecurityScanOutcome>;
  /** Ask the gateway to stop the scan (`security.scanCancel`); resolves its `cancelled` answer. */
  cancel(): Promise<boolean>;
};

/** A scan that ended in `security.scanError`. `code` is the gateway's JSON-RPC error code. */
export class SecurityScanError extends Error {
  readonly code: number;
  readonly jobId: string;
  constructor(jobId: string, code: number, message: string) {
    super(message);
    this.name = "SecurityScanError";
    this.code = code;
    this.jobId = jobId;
  }
}

const PROGRESS = "security.scanProgress";
const DONE = "security.scanDone";
const ERROR = "security.scanError";

function finding(method: string, v: unknown): SecurityFinding {
  const o = record(method, v);
  const b = o["blame"];
  let blame: SecurityFindingBlame | null = null;
  if (b !== null) {
    const r = record(method, b);
    blame = {
      ...r,
      commit_sha: str(method, r, "commit_sha"),
      author_name: nullableStr(method, r, "author_name"),
      author_email: nullableStr(method, r, "author_email"),
      author_time_ms: nullableNum(method, r, "author_time_ms"),
    };
  }
  return {
    ...o,
    item_id: str(method, o, "item_id"),
    service: str(method, o, "service"),
    type: str(method, o, "type"),
    title: str(method, o, "title"),
    pattern_name: str(method, o, "pattern_name"),
    pattern_category: str(method, o, "pattern_category"),
    match_redacted: str(method, o, "match_redacted"),
    match_offset: num(method, o, "match_offset"),
    context_snippet: str(method, o, "context_snippet"),
    modified_at_ms: num(method, o, "modified_at_ms"),
    url: nullableStr(method, o, "url"),
    fingerprint: str(method, o, "fingerprint"),
    external_id: str(method, o, "external_id"),
    blame,
    ...(o["line"] === undefined ? {} : { line: nullableNum(method, o, "line") }),
  };
}

function skipped(method: string, v: unknown): SecuritySkippedConnector {
  const o = record(method, v);
  return { ...o, service: str(method, o, "service"), depth: str(method, o, "depth") };
}

/**
 * Whether the payload itself says the scan was cancelled; `undefined` from a gateway older than
 * 12.14.0, which does not say.
 */
function wireCancelled(method: string, v: unknown): boolean | undefined {
  const o = record(method, v);
  return o["cancelled"] === undefined ? undefined : bool(method, o, "cancelled");
}

/**
 * A `security.scanDone` payload. Unknown keys pass through. `cancelled` is kept only when `true`, so
 * a finished scan carries no such key whichever gateway sent it.
 */
export function validateSecurityScanDone(method: string, v: unknown): SecurityScanOutcome {
  const { cancelled: _wire, ...o } = record(method, v);
  const root = strictOptStr(method, o, "root");
  return {
    ...o,
    ...(wireCancelled(method, v) === true ? { cancelled: true } : {}),
    ...(root === undefined ? {} : { root }),
    jobId: str(method, o, "jobId"),
    durationMs: num(method, o, "durationMs"),
    scanned_at_ms: num(method, o, "scanned_at_ms"),
    items_scanned: num(method, o, "items_scanned"),
    items_skipped_depth: num(method, o, "items_skipped_depth"),
    findings_count: num(method, o, "findings_count"),
    muted_count: num(method, o, "muted_count"),
    findings: arr(method, o["findings"]).map((f) => finding(method, f)),
    skipped_connectors: arr(method, o["skipped_connectors"]).map((s) => skipped(method, s)),
  };
}

/** A `security.scanProgress` payload, or `undefined` when it is malformed (dropped). */
function readProgress(v: unknown): SecurityScanProgress | undefined {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const { jobId, scanned, total } = o;
  if (typeof jobId !== "string" || typeof scanned !== "number" || typeof total !== "number") {
    return undefined;
  }
  return { ...o, jobId, scanned, total };
}

function jobIdOf(v: unknown): string | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const id = (v as { jobId?: unknown }).jobId;
  return typeof id === "string" ? id : undefined;
}

/**
 * Start a scan and follow it. Rejects (with every handler removed) when the `security.scan` call
 * fails or its reply carries no `jobId`.
 */
export async function createSecurityScan(
  ipc: IPCClient,
  params: SecurityScanParams = {},
  opts: SecurityScanOptions = {},
  waits?: Set<(err: Error) => void>,
): Promise<SecurityScanHandle> {
  let jobId: string | undefined;
  let early: Array<{ method: string; params: unknown }> = [];
  let ended = false;
  let closedWith: Error | undefined;
  let cancelAnsweredTrue = false;
  const inflight = new Set<Promise<boolean>>();
  let unsubscribers: Array<() => void> = [];

  let resolveDone: (o: SecurityScanOutcome) => void = () => undefined;
  let rejectDone: (e: unknown) => void = () => undefined;
  const done = new Promise<SecurityScanOutcome>((resolve, reject) => {
    resolveDone = resolve;
    rejectDone = reject;
  });
  // A scan can end before the caller has attached to `done` (it often ends before the reply is
  // read); this keeps that from being reported as an unhandled rejection. The caller's own
  // `await handle.done` still sees the rejection.
  done.catch(() => undefined);

  const teardown = (): void => {
    early = [];
    for (const u of unsubscribers) u();
    unsubscribers = [];
  };

  /** End the job: no further event is handled, and every handler is removed. */
  const end = (): boolean => {
    if (ended) return false;
    ended = true;
    teardown();
    return true;
  };

  const finishDone = (payload: unknown): void => {
    let outcome: SecurityScanOutcome;
    try {
      outcome = validateSecurityScanDone(DONE, payload);
      // The gateway said whether it stopped early: nothing to infer from a cancel's answer.
      if (wireCancelled(DONE, payload) !== undefined) {
        resolveDone(outcome);
        return;
      }
    } catch (e) {
      rejectDone(e);
      return;
    }
    const settle = (): void => {
      resolveDone(cancelAnsweredTrue ? { ...outcome, cancelled: true } : outcome);
    };
    if (inflight.size === 0) {
      settle();
      return;
    }
    void Promise.allSettled(inflight).then(settle);
  };

  const finishError = (payload: unknown, id: string): void => {
    const p = payload as { code?: unknown; message?: unknown };
    if (typeof p.code !== "number" || typeof p.message !== "string") {
      rejectDone(new IpcResponseError(ERROR, '"code" must be a number and "message" a string'));
      return;
    }
    rejectDone(new SecurityScanError(id, p.code, p.message));
  };

  const handle = (method: string, payload: unknown): void => {
    if (ended || jobId === undefined || jobIdOf(payload) !== jobId) return;
    if (method === PROGRESS) {
      const progress = readProgress(payload);
      if (progress === undefined || opts.onProgress === undefined) return;
      try {
        opts.onProgress(progress);
      } catch {
        // A consumer's throw must not break the transport's event dispatch.
      }
      return;
    }
    if (!end()) return;
    if (method === DONE) finishDone(payload);
    else finishError(payload, jobId);
  };

  const register = (method: string): void => {
    const h = (payload: unknown): void => {
      if (jobId === undefined) {
        early.push({ method, params: payload });
        return;
      }
      handle(method, payload);
    };
    ipc.onNotification(method, h);
    unsubscribers.push(() => ipc.offNotification(method, h));
  };
  register(PROGRESS);
  register(DONE);
  register(ERROR);

  // A gateway that dies before the final event must reject `done`, not strand it. Before the id is
  // known the close is only recorded: the pending `security.scan` call is failed by the transport,
  // and that failure is what the caller sees.
  const onClose = (err: Error): void => {
    if (jobId === undefined) {
      closedWith = err;
      return;
    }
    if (end()) rejectDone(err);
  };
  unsubscribers.push(trackNotificationWait(ipc, onClose, waits));

  let reply: unknown;
  try {
    reply = await ipc.call(
      "security.scan",
      {
        service: params.service,
        ...(params.extended === true ? { extended: true } : {}),
        ...(params.root === undefined ? {} : { root: params.root }),
      },
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
  } catch (e) {
    end();
    throw e;
  }
  const id = jobIdOf(reply);
  if (id === undefined) {
    end();
    throw new IpcResponseError("security.scan", '"jobId" must be a string');
  }
  jobId = id;
  const buffered = early;
  early = [];
  for (const ev of buffered) handle(ev.method, ev.params);
  if (closedWith !== undefined && end()) rejectDone(closedWith);

  const cancel = async (): Promise<boolean> => {
    const p = (async (): Promise<boolean> => {
      const raw = await ipc.call("security.scanCancel", { jobId: id });
      const cancelled = bool(
        "security.scanCancel",
        record("security.scanCancel", raw),
        "cancelled",
      );
      if (cancelled) cancelAnsweredTrue = true;
      return cancelled;
    })();
    inflight.add(p);
    try {
      return await p;
    } finally {
      inflight.delete(p);
    }
  };

  return { jobId: id, done, cancel };
}
