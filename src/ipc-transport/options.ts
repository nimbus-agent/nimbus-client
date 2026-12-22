/** What a connection and a call can be configured with, and how a timeout value is read. */

/** Options for {@link IPCClient}. */
export type IPCClientOptions = {
  /**
   * Per-request timeout in milliseconds. A `call()` that receives no matching
   * response within this window rejects with a timeout error, freeing the
   * pending slot. `0` disables the timeout (a wedged gateway then hangs the
   * call forever — the pre-timeout behaviour), as does any value that is not a
   * finite number greater than `0` (a negative number, `NaN`, `Infinity`). A
   * value above 2147483647 (about 24.8 days, the most a timer can wait) is
   * capped there. Default: 30000.
   */
  requestTimeoutMs?: number;
};

export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

/** The longest delay `setTimeout` honours (2^31 − 1 ms); a longer one fires after about 1 ms. */
const MAX_TIMER_DELAY_MS = 2_147_483_647;

/**
 * The one reading of a timeout value, for every timer this client arms: `undefined` (no timeout)
 * when `t` is not a finite number greater than `0` — `0`, a negative number, `NaN`, `Infinity` —
 * else `t` capped at the timer ceiling, since `setTimeout` treats a longer delay as about 1 ms.
 */
export function effectiveTimeoutMs(t: number): number | undefined {
  if (!Number.isFinite(t) || t <= 0) return undefined;
  return Math.min(t, MAX_TIMER_DELAY_MS);
}

/** Per-call options for {@link IPCClient.call}. */
export interface CallOptions {
  /**
   * Timeout for this call only, in milliseconds, overriding the connection's
   * `requestTimeoutMs` (shorter or longer). Any value that is not a finite number greater than
   * `0` — `0`, a negative number, `NaN`, `Infinity` — disables it for this call, and a value above
   * 2147483647 is capped there, as for `requestTimeoutMs`. Absent: the connection's timeout
   * applies. The timeout error's message
   * starts `IPC request timed out after`, as the connection-level one does.
   */
  timeoutMs?: number;
}
