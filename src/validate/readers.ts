/** The field readers every guard is built from, and the error they throw. */

// The field readers below are exported for the namespace modules (items.ts, consent-history.ts,
// egress-feed.ts); index.ts re-exports only IpcResponseError, so they are not public API.

/** Thrown when a Gateway response does not match its expected shape. */
export class IpcResponseError extends Error {
  constructor(method: string, detail: string) {
    super(`Invalid ${method} response: ${detail}`);
    this.name = "IpcResponseError";
  }
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function record(method: string, v: unknown): Record<string, unknown> {
  if (!isRecord(v)) throw new IpcResponseError(method, "expected an object");
  return v;
}

export function str(method: string, o: Record<string, unknown>, key: string): string {
  const v = o[key];
  if (typeof v !== "string") throw new IpcResponseError(method, `"${key}" must be a string`);
  return v;
}

export function num(method: string, o: Record<string, unknown>, key: string): number {
  const v = o[key];
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new IpcResponseError(method, `"${key}" must be a finite number`);
  }
  return v;
}

export function bool(method: string, o: Record<string, unknown>, key: string): boolean {
  const v = o[key];
  if (typeof v !== "boolean") throw new IpcResponseError(method, `"${key}" must be a boolean`);
  return v;
}

export function arr(method: string, v: unknown): unknown[] {
  if (!Array.isArray(v)) throw new IpcResponseError(method, "expected an array");
  return v;
}

/** An array field whose every element must be a string. */
export function strArr(method: string, o: Record<string, unknown>, key: string): string[] {
  return arr(method, o[key]).map((s) => {
    if (typeof s !== "string") {
      throw new IpcResponseError(method, `"${key}" must contain only strings`);
    }
    return s;
  });
}

/**
 * A success arm's `ok` flag, which must be the literal `true`: on the methods that use
 * this, `ok: false` is not a resolved failure shape, so it throws instead of passing
 * through. A statement, not a field read, so each caller keeps checking `ok` before
 * anything else in the payload.
 */
export function requireOk(method: string, o: Record<string, unknown>): void {
  if (!bool(method, o, "ok")) throw new IpcResponseError(method, `"ok" must be true`);
}

export function optStr(o: Record<string, unknown>, key: string): string | undefined {
  const v = o[key];
  return typeof v === "string" ? v : undefined;
}

export function optNum(o: Record<string, unknown>, key: string): number | undefined {
  const v = o[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/*
 * Strict optional readers (spec D3): an absent key reads as `undefined`; a key that is present
 * but mistyped — `null` included — throws `IpcResponseError`, as `validateWorkflowRun`'s
 * `status` does. Unlike `optStr` / `optNum`, which silently drop a mistyped value. New
 * validators use these.
 */

export function strictOptStr(
  method: string,
  o: Record<string, unknown>,
  key: string,
): string | undefined {
  const v = o[key];
  if (v === undefined) return undefined;
  if (typeof v !== "string") {
    throw new IpcResponseError(method, `"${key}" must be a string when present`);
  }
  return v;
}

export function strictOptNum(
  method: string,
  o: Record<string, unknown>,
  key: string,
): number | undefined {
  const v = o[key];
  if (v === undefined) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new IpcResponseError(method, `"${key}" must be a finite number when present`);
  }
  return v;
}

export function strictOptBool(
  method: string,
  o: Record<string, unknown>,
  key: string,
): boolean | undefined {
  const v = o[key];
  if (v === undefined) return undefined;
  if (typeof v !== "boolean") {
    throw new IpcResponseError(method, `"${key}" must be a boolean when present`);
  }
  return v;
}

export function nullableNum(
  method: string,
  o: Record<string, unknown>,
  key: string,
): number | null {
  const v = o[key];
  if (v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new IpcResponseError(method, `"${key}" must be a number or null`);
  }
  return v;
}

export function nullableStr(
  method: string,
  o: Record<string, unknown>,
  key: string,
): string | null {
  const v = o[key];
  if (v === null) return null;
  if (typeof v !== "string") {
    throw new IpcResponseError(method, `"${key}" must be a string or null`);
  }
  return v;
}

export function nullableBool(
  method: string,
  o: Record<string, unknown>,
  key: string,
): boolean | null {
  const v = o[key];
  if (v === null) return null;
  if (typeof v !== "boolean") {
    throw new IpcResponseError(method, `"${key}" must be a boolean or null`);
  }
  return v;
}

/** `{ ok: boolean }` — result of `engine.cancelStream`. */
export function validateOk(method: string, v: unknown): { ok: boolean } {
  const o = record(method, v);
  return { ok: bool(method, o, "ok") };
}
