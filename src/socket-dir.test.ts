import { afterAll, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { IPCClient } from "./ipc-transport.js";
import {
  checkPrivateSocketDir,
  defaultPosixSocketDir,
  fallbackDirPath,
  privateSocketDirFor,
  SocketDirUnsafeError,
} from "./socket-dir.js";

/** An `IPCClient` whose fallback folder is computed against a test temp folder (Linux rules). */
class TestClient extends IPCClient {
  constructor(
    path: string,
    private readonly tmp: string,
  ) {
    super(path);
  }
  protected override socketFolderContext() {
    return { platform: "linux" as const, euid: process.geteuid?.() ?? 0, tmp: this.tmp };
  }
}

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

  test("which socket paths sit in the fallback folder", () => {
    const linux = (p: string, tmp = "/tmp") => privateSocketDirFor(p, "linux", 1000, tmp);
    expect(linux("/tmp/nimbus-1000/nimbus-gateway.sock")).toBe("/tmp/nimbus-1000");
    expect(linux("/var/tmp/nimbus-1000/nimbus-gateway.sock", "/var/tmp")).toBe(
      "/var/tmp/nimbus-1000",
    );
    expect(linux("/run/user/1000/nimbus-gateway.sock")).toBeUndefined();
    expect(linux("/tmp/nimbus-1000/./x.sock")).toBe("/tmp/nimbus-1000");
    expect(linux("/tmp/nimbus-1000/../nimbus-1000/x.sock")).toBe("/tmp/nimbus-1000");
    expect(linux("/tmp/nimbus-1000/nimbus-gateway-demo-abc123.sock")).toBe("/tmp/nimbus-1000");
    expect(linux("/tmp/nimbus-1001/x.sock")).toBeUndefined();
    const mac = (p: string) => privateSocketDirFor(p, "darwin", 501, "/var/x");
    expect(mac("/tmp/nimbus-501/nimbus-gateway.sock")).toBe("/tmp/nimbus-501");
    expect(mac("/private/tmp/nimbus-501/x.sock")).toBe("/private/tmp/nimbus-501");
    expect(mac("/var/folders/ab/T/nimbus-gateway.sock")).toBeUndefined();
    // macOS volumes are case-insensitive by default: a case variant names the same folder.
    expect(mac("/tmp/NIMBUS-501/x.sock")).toBe("/tmp/NIMBUS-501");
    expect(mac("/Private/TMP/nimbus-501/x.sock")).toBe("/Private/TMP/nimbus-501");
    // Linux is case-sensitive: a case variant is a different folder.
    expect(linux("/tmp/NIMBUS-1000/x.sock")).toBeUndefined();
    expect(privateSocketDirFor(String.raw`\\.\pipe\nimbus-gateway`, "win32", 0, "C:\\t")).toBe(
      undefined,
    );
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
      expect(privateSocketDirFor("nimbus-1000/nimbus-gateway.sock", "linux", 1000, here)).toBe(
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
    const tmp = join(root, "t");
    mkdirSync(tmp);
    const dir = join(tmp, `nimbus-${euid}`);
    mkdirSync(dir);
    chmodSync(dir, 0o755);
    const client = new TestClient(join(dir, "nimbus-gateway.sock"), tmp);
    const err = await client.connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(SocketDirUnsafeError);
    expect(String(err)).toContain(`Refusing to connect to ${join(dir, "nimbus-gateway.sock")}`);
    expect(String(err)).toContain("mode 755");
    expect(String(err)).toContain("XDG_RUNTIME_DIR");
  });

  test("a missing fallback folder dials as usual (the gateway is simply not running)", async () => {
    const tmp = join(root, "t2");
    mkdirSync(tmp);
    const client = new TestClient(join(tmp, `nimbus-${euid}`, "nimbus-gateway.sock"), tmp);
    const err = await client.connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeDefined();
    expect(err).not.toBeInstanceOf(SocketDirUnsafeError);
  });

  test("a socket outside the fallback folder is never checked", async () => {
    const wide = mk("elsewhere", 0o755);
    const client = new TestClient(join(wide, "nimbus-gateway.sock"), root);
    const err = await client.connect().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).not.toBeInstanceOf(SocketDirUnsafeError);
  });
});
