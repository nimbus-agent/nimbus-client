import { afterAll, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { IPCClient } from "./ipc-transport.js";
import {
  assertSocketDirSafe,
  checkPrivateSocketDir,
  defaultPosixSocketDir,
  fallbackDirPath,
  physicalPath,
  privateSocketDirFor,
  SocketDirUnsafeError,
  socketFolderToCheck,
  traversedSocketFolder,
} from "./socket-dir.js";

const env =
  (o: Record<string, string>) =>
  (k: string): string | undefined =>
    o[k];

/** The S5 parity table — the gateway, the CLI and the Rust bridge carry these rows verbatim. */
describe("socket folder derivation (S5 parity table)", () => {
  test("default socket folders", () => {
    expect(defaultPosixSocketDir("linux", env({}), 1000, "/tmp")).toBe("/tmp/nimbus-1000");
    expect(defaultPosixSocketDir("linux", env({ XDG_RUNTIME_DIR: "" }), 1000, "/var/tmp")).toBe(
      "/var/tmp/nimbus-1000",
    );
    expect(
      defaultPosixSocketDir("linux", env({ XDG_RUNTIME_DIR: "/run/user/1000" }), 1000, "/tmp"),
    ).toBe("/run/user/1000");
    expect(defaultPosixSocketDir("darwin", env({}), 501, "/var/x")).toBe("/tmp/nimbus-501");
    expect(defaultPosixSocketDir("darwin", env({ TMPDIR: "" }), 501, "/var/x")).toBe(
      "/tmp/nimbus-501",
    );
    expect(
      defaultPosixSocketDir("darwin", env({ TMPDIR: "/var/folders/ab/T/" }), 501, "/var/x"),
    ).toBe("/var/folders/ab/T/");
  });

  test("the fallback folder does not depend on XDG_RUNTIME_DIR or TMPDIR", () => {
    expect(fallbackDirPath("linux", 1000, "/tmp")).toBe("/tmp/nimbus-1000");
    expect(fallbackDirPath("darwin", 501, "/var/x")).toBe("/tmp/nimbus-501");
  });

  test("which socket paths are checked: any folder named exactly nimbus-<euid>", () => {
    const linux = (p: string) => privateSocketDirFor(p, "linux", 1000);
    expect(linux("/tmp/nimbus-1000/nimbus-gateway.sock")).toBe("/tmp/nimbus-1000");
    // Whatever TMPDIR the gateway used: the client need not agree on the temp folder.
    expect(linux("/var/tmp/nimbus-1000/nimbus-gateway.sock")).toBe("/var/tmp/nimbus-1000");
    expect(linux("/home/u/nimbus-1000/x.sock")).toBe("/home/u/nimbus-1000");
    expect(linux("/run/user/1000/nimbus-gateway.sock")).toBeUndefined();
    expect(linux("/tmp/nimbus-1000/./x.sock")).toBe("/tmp/nimbus-1000");
    expect(linux("/tmp/nimbus-1000/../nimbus-1000/x.sock")).toBe("/tmp/nimbus-1000");
    expect(linux("/tmp/nimbus-1000/nimbus-gateway-demo-abc123.sock")).toBe("/tmp/nimbus-1000");
    expect(linux("/tmp/nimbus-1001/x.sock")).toBeUndefined();
    expect(linux("/tmp/nimbus-10000/x.sock")).toBeUndefined();
    // Linux is case-sensitive: a case variant is a different folder.
    expect(linux("/tmp/NIMBUS-1000/x.sock")).toBeUndefined();
    const mac = (p: string) => privateSocketDirFor(p, "darwin", 501);
    expect(mac("/tmp/nimbus-501/nimbus-gateway.sock")).toBe("/tmp/nimbus-501");
    expect(mac("/private/tmp/nimbus-501/x.sock")).toBe("/private/tmp/nimbus-501");
    expect(mac("/var/folders/ab/T/nimbus-gateway.sock")).toBeUndefined();
    // macOS volumes are case-insensitive by default: a case variant names the same folder.
    expect(mac("/tmp/NIMBUS-501/x.sock")).toBe("/tmp/NIMBUS-501");
    expect(privateSocketDirFor(String.raw`\\.\pipe\nimbus-gateway`, "win32", 0)).toBeUndefined();
  });
});

describe("socketFolderToCheck when nothing on the path resolves", () => {
  test("a path whose folders do not exist is judged by its text alone", () => {
    expect(socketFolderToCheck("/no-such-root-s5/a/g.sock", "linux", 1000)).toBeUndefined();
    expect(socketFolderToCheck("/no-such-root-s5/nimbus-1000/g.sock", "linux", 1000)).toBe(
      "/no-such-root-s5/nimbus-1000",
    );
    expect(
      socketFolderToCheck("/no-such-root-s5/nimbus-1000/g.sock", "win32", 1000),
    ).toBeUndefined();
  });
});

describe.skipIf(process.platform === "win32")("a relative socket path", () => {
  test("is resolved against the working directory, as the dial resolves it", () => {
    const cwd = process.cwd();
    const work = mkdtempSync(join(tmpdir(), "nimbus-s5-cwd-"));
    try {
      process.chdir(work);
      // Read back: macOS reports /tmp as /private/tmp once you are in it.
      const here = process.cwd();
      expect(privateSocketDirFor("nimbus-1000/nimbus-gateway.sock", "linux", 1000)).toBe(
        join(here, "nimbus-1000"),
      );
    } finally {
      process.chdir(cwd);
      rmSync(work, { recursive: true, force: true });
    }
  });
});

describe.skipIf(process.platform === "win32")("checkPrivateSocketDir (real folders)", () => {
  const root = mkdtempSync(join(tmpdir(), "nimbus-client-s5-"));
  afterAll(() => {
    try {
      // A 000 folder cannot be listed, so rm would fail; it exists only if its test ran.
      if (existsSync(join(root, "none"))) chmodSync(join(root, "none"), 0o700);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  const euid = process.geteuid?.() ?? 0;
  const mk = (name: string, mode: number): string => {
    const d = join(root, name);
    mkdirSync(d);
    chmodSync(d, mode);
    return d;
  };

  test("a 0700 folder we own is private", () => {
    expect(checkPrivateSocketDir(mk("ok", 0o700), euid)).toBeUndefined();
  });

  test("each unsafe shape gives its reason, in the fixed order", () => {
    expect(checkPrivateSocketDir(mk("wide", 0o755), euid)).toBe("mode 755");
    expect(checkPrivateSocketDir(mk("none", 0o000), euid)).toBe("mode 000");
    const target = mk("target", 0o700);
    symlinkSync(target, join(root, "link"));
    expect(checkPrivateSocketDir(join(root, "link"), euid)).toBe("a symbolic link");
    symlinkSync(join(root, "gone"), join(root, "dangling"));
    expect(checkPrivateSocketDir(join(root, "dangling"), euid)).toBe("a symbolic link");
    writeFileSync(join(root, "file"), "");
    expect(checkPrivateSocketDir(join(root, "file"), euid)).toBe("not a directory");
    expect(checkPrivateSocketDir(target, euid + 1)).toBe(`owned by uid ${euid}`);
    expect(checkPrivateSocketDir(join(root, "absent"), euid)).toBe("missing");
  });

  test("connect() refuses a socket in an unsafe fallback folder, before dialling", async () => {
    const dir = join(root, `nimbus-${euid}`);
    mkdirSync(dir);
    chmodSync(dir, 0o755);
    const client = new IPCClient(join(dir, "nimbus-gateway.sock"));
    const err = await client.connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(SocketDirUnsafeError);
    expect(String(err)).toContain(`Refusing to connect to ${join(dir, "nimbus-gateway.sock")}`);
    expect(String(err)).toContain("mode 755");
    expect(String(err)).toContain("XDG_RUNTIME_DIR");
  });

  test("a link followed by .. is judged where the dial lands, not where the path text points", async () => {
    // <root>/entry -> <root>/attacker/child, so <root>/entry/.. is <root>/attacker, not <root>.
    mkdirSync(join(root, "attacker", "child"), { recursive: true });
    const landed = join(root, "attacker", `nimbus-${euid}`);
    mkdirSync(landed);
    chmodSync(landed, 0o755);
    symlinkSync(join(root, "attacker", "child"), join(root, "entry"));
    const path = `${root}/entry/../nimbus-${euid}/nimbus-gateway.sock`;
    const err = await new IPCClient(path).connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(SocketDirUnsafeError);
    expect(String(err)).toContain(`${realpathSync(landed)} is not a private folder`);
  });

  test("a folder segment of .. after a link is resolved physically too", () => {
    mkdirSync(join(root, "elsewhere-wide", "x"), { recursive: true });
    chmodSync(join(root, "elsewhere-wide"), 0o755);
    const named = join(root, `nimbus-${euid}-dotdot`);
    mkdirSync(named);
    symlinkSync(join(root, "elsewhere-wide", "x"), join(named, "sub"));
    // Lexically the folder is <named>; the kernel lands in <root>/elsewhere-wide.
    expect(traversedSocketFolder(`${named}/sub/../s.sock`, named)).toBe(
      realpathSync(join(root, "elsewhere-wide")),
    );
  });

  test("a path whose text names another folder but whose link lands in nimbus-<euid> is checked", async () => {
    const landed = join(root, "deep", `nimbus-${euid}`);
    mkdirSync(join(landed, "x"), { recursive: true });
    chmodSync(landed, 0o755);
    symlinkSync(join(landed, "x"), join(root, "hop"));
    // Text: <root>/hop/.. → <root> (not a nimbus folder); kernel: <landed>.
    const err = await new IPCClient(`${root}/hop/../g.sock`).connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(SocketDirUnsafeError);
    expect(String(err)).toContain(`${realpathSync(landed)} is not a private folder`);
  });

  test("a link AT the folder that points at a nimbus-<euid> folder is refused, not skipped", async () => {
    const target = join(root, "target", `nimbus-${euid}`);
    mkdirSync(target, { recursive: true });
    chmodSync(target, 0o700);
    symlinkSync(target, join(root, "alias"));
    const err = await new IPCClient(join(root, "alias", "g.sock")).connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(SocketDirUnsafeError);
    expect(String(err)).toContain("(a symbolic link)");
  });

  test("a link chain past the kernel's 40-link budget is refused quickly, not walked exponentially", () => {
    // a1 -> a2/a2 -> ... : each link names the next twice; without one shared budget the walk is 2^n.
    const chain = join(root, "chain");
    mkdirSync(chain);
    // 24 links: under a depth-only limit of 40 (never tripped) yet 2^24 walks; well over the
    // shared budget of 40, so it throws at once.
    for (let i = 1; i < 24; i++) symlinkSync(`a${i + 1}/a${i + 1}`, join(chain, `a${i}`));
    symlinkSync(".", join(chain, "a24"));
    const t0 = Date.now();
    expect(() => physicalPath(`${chain}/a1`)).toThrow("ELOOP");
    expect(Date.now() - t0).toBeLessThan(2000);
    // The 0.23.0 call shape still compiles; links already followed spend from the same budget.
    expect(() => physicalPath(`${chain}/a1`, 40)).toThrow("ELOOP");
  });

  test("a folder that appears between the check and the dial is checked again once connected", () => {
    const dir = join(root, `late-${euid}`, `nimbus-${euid}`);
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o755);
    const sock = join(dir, "g.sock");
    const ctx = { platform: process.platform, euid };
    // Before the dial a missing folder passes; after a successful dial nothing but a private one does.
    expect(() =>
      assertSocketDirSafe(join(root, "absent", `nimbus-${euid}`, "s"), ctx),
    ).not.toThrow();
    expect(() =>
      assertSocketDirSafe(join(root, "absent", `nimbus-${euid}`, "s"), ctx, "after"),
    ).toThrow(SocketDirUnsafeError);
    expect(() => assertSocketDirSafe(sock, ctx, "after")).toThrow(/mode 755/);
  });

  test("a refusal after the dial tears the connection down before anything is sent", async () => {
    const dir = join(root, "listen-ok", `nimbus-${euid}`);
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o700);
    const sock = join(dir, "g.sock");
    const server = Bun.listen({ unix: sock, socket: { data() {} } });
    // The folder changes hands in the gap: by the second look it is open to others.
    class SecondLookForeign extends IPCClient {
      private looks = 0;
      protected override socketFolderContext() {
        this.looks += 1;
        if (this.looks === 2) chmodSync(dir, 0o755);
        return { platform: process.platform, euid };
      }
    }
    try {
      const err = await new SecondLookForeign(sock).connect().then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(err).toBeInstanceOf(SocketDirUnsafeError);
      expect(String(err)).toContain("(mode 755)");
    } finally {
      server.stop(true);
    }
  });

  test("a missing fallback folder dials as usual (the gateway is simply not running)", async () => {
    const t2 = join(root, "t2");
    mkdirSync(t2);
    const client = new IPCClient(join(t2, `nimbus-${euid}`, "nimbus-gateway.sock"));
    const err = await client.connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeDefined();
    expect(err).not.toBeInstanceOf(SocketDirUnsafeError);
  });

  test("a socket outside the fallback folder is never checked", async () => {
    const wide = mk("elsewhere", 0o755);
    const client = new IPCClient(join(wide, "nimbus-gateway.sock"));
    const err = await client.connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).not.toBeInstanceOf(SocketDirUnsafeError);
  });
});
