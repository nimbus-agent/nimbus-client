/**
 * The private socket folder (Nimbus IPC secrets S5).
 *
 * On Linux without `XDG_RUNTIME_DIR`, and on macOS without `TMPDIR`, the gateway listens in
 * `<tmp>/nimbus-<euid>/` (macOS: `/tmp/nimbus-<euid>/`), a `0700` folder it creates. Another
 * local user could create that folder first, so a client checks it before dialling and refuses
 * one that is not a private folder owned by its own effective uid. Folders the user or the OS
 * chose (`XDG_RUNTIME_DIR`, a set `TMPDIR`) are not checked unless the socket's folder is itself
 * named `nimbus-<euid>`.
 *
 * The gateway, the Nimbus CLI and the desktop bridge carry the same derivation; their parity
 * tests hold the copies equal.
 */
import { lstatSync, readlinkSync } from "node:fs";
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
 * The socket's folder when it is a private-socket folder — named exactly `nimbus-<euid>` — else
 * `undefined`; never on Windows. Deciding by the folder's NAME, not by recomputing the temp
 * folder, means a client whose `TMPDIR` differs from the gateway's (or is relative) still checks
 * the folder the gateway recorded in `gateway.json`; a folder of that name anywhere else is only
 * checked more strictly, never less. A relative path is resolved against the working directory,
 * as the dial resolves it. On macOS the name compares case-insensitively (the default volume is).
 */
export function privateSocketDirFor(
  socketPath: string,
  platform: NodeJS.Platform,
  euid: number,
): string | undefined {
  if (platform !== "linux" && platform !== "darwin") return undefined;
  const dir = posix.dirname(posix.resolve(socketPath));
  const name = posix.basename(dir);
  const want = `nimbus-${euid}`;
  const hit = platform === "darwin" ? name.toLowerCase() === want : name === want;
  return hit ? dir : undefined;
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

/**
 * `p` resolved the way the kernel walks it: each link is followed where it occurs, and `..` steps up
 * from the REAL location reached so far. (`realpathSync`, `.native` included, normalises `..`
 * lexically first under Bun, which is exactly the mismatch this avoids.) Throws on a missing
 * component, or after 40 links in all (the kernel's limit).
 */
export function physicalPath(p: string, depth = 0): string {
  // `depth` (links already followed by the caller) keeps the 0.23.0 call shape; it now spends
  // from the one budget of 40 rather than bounding recursion alone.
  return walkPhysical(p, { left: 40 - depth });
}

function walkPhysical(p: string, budget: { left: number }): string {
  let cur = "/";
  for (const seg of p.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      cur = posix.dirname(cur);
      continue;
    }
    const next = posix.join(cur, seg);
    if (lstatSync(next).isSymbolicLink()) {
      // One budget for every link followed, as the kernel counts them: a depth limit alone lets
      // sibling links fan out exponentially before anything reaches it.
      budget.left -= 1;
      if (budget.left < 0) throw new Error("ELOOP");
      const target = readlinkSync(next);
      cur = walkPhysical(target.startsWith("/") ? target : `${cur}/${target}`, budget);
    } else {
      cur = next;
    }
  }
  return cur;
}

/**
 * The folder a dial to `socketPath` actually traverses: the real path of its parent joined with the
 * folder's own name, so a link earlier in the path followed by `..` (`/a/link/../nimbus-1000/s`)
 * is judged where the kernel lands, not where the lexical normalisation points. The folder itself
 * is not resolved, so a final symbolic link is still seen and refused. Falls back to `lexical`
 * when the parent cannot be resolved (then the dial cannot reach a folder there either).
 */
export function traversedSocketFolder(socketPath: string, lexical: string): string {
  const raw = socketPath.startsWith("/") ? socketPath : `${process.cwd()}/${socketPath}`;
  const rawDir = posix.dirname(raw);
  const name = posix.basename(rawDir);
  try {
    // A folder segment of `.` or `..` is no name to keep: resolve the whole folder physically.
    if (name === "." || name === ".." || name === "") return physicalPath(rawDir);
    return posix.join(physicalPath(posix.dirname(rawDir)), name);
  } catch {
    return lexical;
  }
}

/**
 * The folder to check before dialling `socketPath`, or `undefined` when none: the folder the dial
 * actually reaches, when it, the folder the path text names, or the folder a final link points at
 * is a private-socket folder (`nimbus-<euid>`). All three, because a link can make the text name
 * one folder and the dial reach another.
 */
export function socketFolderToCheck(
  socketPath: string,
  platform: NodeJS.Platform,
  euid: number,
): string | undefined {
  if (platform !== "linux" && platform !== "darwin") return undefined;
  const lexical = posix.dirname(posix.resolve(socketPath));
  const physical = traversedSocketFolder(socketPath, lexical);
  const named = (dir: string): boolean =>
    privateSocketDirFor(posix.join(dir, "s"), platform, euid) !== undefined;
  return named(lexical) || named(physical) || named(reachedFolder(socketPath))
    ? physical
    : undefined;
}

/**
 * The folder the kernel finally reaches, a link AT the folder followed too (`/tmp/alias` pointing at
 * `/tmp/nimbus-1000`). Only its name is used: the folder checked stays the unresolved one, so such a
 * link is then refused as a symbolic link. `""` when nothing resolves.
 */
function reachedFolder(socketPath: string): string {
  const raw = socketPath.startsWith("/") ? socketPath : `${process.cwd()}/${socketPath}`;
  try {
    return physicalPath(posix.dirname(raw));
  } catch {
    return "";
  }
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
  ctx: { platform: NodeJS.Platform; euid: number },
  when: "before" | "after" = "before",
): void {
  const dir = socketFolderToCheck(socketPath, ctx.platform, ctx.euid);
  if (dir === undefined) return;
  const reason = checkPrivateSocketDir(dir, ctx.euid);
  if (reason === undefined) return;
  // Before the dial a missing folder only means no gateway is listening, and the dial says so.
  // After a dial that SUCCEEDED the socket's folder must exist and be ours: one created by another
  // user in the gap between the two checks is foreign (another user cannot make a folder ours).
  if (reason === "missing" && when === "before") return;
  throw new SocketDirUnsafeError(socketPath, dir, reason);
}
