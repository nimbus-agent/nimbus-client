/** The calls waiting for their response: registering one, settling it, and failing them all. */

import { JsonRpcError, jsonRpcErrorCode, jsonRpcErrorData, jsonRpcErrorMessage } from "./errors.js";

export type Pending = {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
};

/**
 * Registers `key` as waiting, then sends its request with `write`. Settles when the entry is
 * resolved or rejected, when `timeoutMs` passes (`undefined`: never), or at once when `write`
 * answers that there is no socket to send on.
 */
export function awaitResponse<T>(
  pending: Map<string, Pending>,
  request: { key: string; method: string; timeoutMs: number | undefined },
  write: () => boolean,
): Promise<T> {
  const { key, method, timeoutMs } = request;
  return new Promise<T>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = (): void => {
      if (timer !== undefined) clearTimeout(timer);
    };
    pending.set(key, {
      resolve: (v) => {
        clear();
        resolve(v as T);
      },
      reject: (e) => {
        clear();
        reject(e);
      },
    });
    if (timeoutMs !== undefined) {
      timer = setTimeout(() => {
        // Only fire if still pending; the response handler deletes the entry.
        if (pending.delete(key)) {
          reject(new Error(`IPC request timed out after ${timeoutMs}ms: ${method}`));
        }
      }, timeoutMs);
    }
    if (!write()) {
      pending.delete(key);
      clear();
      reject(new Error(`IPC write failed: transport not connected (${method})`));
    }
  });
}

/** Settles `pend` with a response frame: its `result`, or its `error` as a {@link JsonRpcError}. */
export function settleWithResponse(pend: Pending, frame: Record<string, unknown>): void {
  if (Object.hasOwn(frame, "error")) {
    const raw = frame["error"];
    pend.reject(
      new JsonRpcError(jsonRpcErrorMessage(raw), jsonRpcErrorCode(raw), jsonRpcErrorData(raw)),
    );
    return;
  }
  pend.resolve(Object.hasOwn(frame, "result") ? frame["result"] : undefined);
}
