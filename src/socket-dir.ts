/**
 * The private socket folder (Nimbus IPC secrets S5).
 *
 * On Linux without `XDG_RUNTIME_DIR`, and on macOS without `TMPDIR`, the gateway listens in
 * `<tmp>/nimbus-<euid>/` (macOS: `/tmp/nimbus-<euid>/`), a `0700` folder it creates. Another
 * local user could create that folder first, so a client checks it before dialling and refuses
 * one that is not a private folder owned by its own effective uid. Folders the user or the OS
 * chose (`XDG_RUNTIME_DIR`, a set `TMPDIR`) are not checked.
 *
 * The gateway, the Nimbus CLI and the desktop bridge carry the same derivation; their parity
 * tests hold the copies equal.
 */
import { lstatSync } from "node:fs";
import { posix } from "node:path";

export type PosixPlatform = "linux" | "darwin";

/** An environment variable, with an exported-but-empty value read as unset. */
export function envNonEmpty(
  get: (key: string) => string | undefined,
  key: string,
): string | undefined {
  const v = get(key);
  return v !== undefined && v.length > 0 ? v : undefined;
}

/** The private fallback folder, whatever `XDG_RUNTIME_DIR` / `TMPDIR` say. */
export function fallbackDirPath(platform: PosixPlatform, euid: number, tmp: string): string {
  return platform === "darwin" ? `/tmp/nimbus-${euid}` : posix.join(tmp, `nimbus-${euid}`);
}

/** The folder the gateway's socket lives in by default. */
export function defaultPosixSocketDir(
  platform: PosixPlatform,
  get: (key: string) => string | undefined,
  euid: number,
  tmp: string,
): string {
  const chosen = envNonEmpty(get, platform === "darwin" ? "TMPDIR" : "XDG_RUNTIME_DIR");
  return chosen ?? fallbackDirPath(platform, euid, tmp);
}

/**
 * The fallback folder when `socketPath` sits directly in it (compared after normalising `.` and
 * `..`; on macOS `/private/tmp` is `/tmp`), else `undefined`. Never a folder on Windows.
 */
export function privateSocketDirFor(
  socketPath: string,
  platform: NodeJS.Platform,
  euid: number,
  tmp: string,
): string | undefined {
  if (platform !== "linux" && platform !== "darwin") return undefined;
  const dir = posix.dirname(posix.resolve("/", socketPath));
  const fallback = fallbackDirPath(platform, euid, tmp);
  if (dir === fallback) return dir;
  if (platform === "darwin" && dir === `/private${fallback}`) return dir;
  return undefined;
}

/**
 * `undefined` when `dir` is a private folder owned by `euid`, else why not. Checked in a fixed
 * order (the copies must agree): a symbolic link, not a directory, owner, mode. `missing` when
 * nothing is there.
 */
export function checkPrivateSocketDir(dir: string, euid: number): string | undefined {
  const st = lstatSync(dir, { throwIfNoEntry: false });
  if (st === undefined) return "missing";
  if (st.isSymbolicLink()) return "a symbolic link";
  if (!st.isDirectory()) return "not a directory";
  if (st.uid !== euid) return `owned by uid ${st.uid}`;
  const mode = st.mode & 0o777;
  if (mode !== 0o700) return `mode ${mode.toString(8).padStart(3, "0")}`;
  return undefined;
}

/** A socket folder another user may control. The message names paths only, never contents. */
export class SocketDirUnsafeError extends Error {
  constructor(socketPath: string, dir: string, reason: string) {
    super(
      `Refusing to connect to ${socketPath}: ${dir} is not a private folder owned by you (${reason}). ` +
        "Another user may have created it. Set XDG_RUNTIME_DIR (Linux) or TMPDIR (macOS) to a " +
        `private folder, or remove ${dir}, and start Nimbus again.`,
    );
    this.name = "SocketDirUnsafeError";
  }
}

/** Throws `SocketDirUnsafeError` when `socketPath` is in an unsafe fallback folder. */
export function assertSocketDirSafe(
  socketPath: string,
  ctx: { platform: NodeJS.Platform; euid: number; tmp: string },
): void {
  const dir = privateSocketDirFor(socketPath, ctx.platform, ctx.euid, ctx.tmp);
  if (dir === undefined) return;
  const reason = checkPrivateSocketDir(dir, ctx.euid);
  if (reason === undefined || reason === "missing") return;
  throw new SocketDirUnsafeError(socketPath, dir, reason);
}
