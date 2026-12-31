import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { SURFACE_FILE } from "./api-surface.ts";
import { CJS_ENTRY, checkDist, ESM_ENTRY, embeddedFileUrls, valueNames } from "./check-dist.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A built package in a temporary folder, loaded by the real Node. */
function built(files: { cjs?: string; esm?: string; surface?: string } = {}): string {
  const root = mkdtempSync(join(tmpdir(), "nimbus-client-dist-"));
  dirs.push(root);
  mkdirSync(join(root, "dist"));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "package.json"), `{ "type": "module" }`);
  writeFileSync(join(root, SURFACE_FILE), files.surface ?? "Shape type\none value\ntwo value\n");
  writeFileSync(join(root, CJS_ENTRY), files.cjs ?? "exports.one = 1; exports.two = 2;");
  writeFileSync(join(root, ESM_ENTRY), files.esm ?? "export const one = 1, two = 2;");
  return root;
}

describe("checkDist", () => {
  test("accepts a package whose entries export the listed values", () => {
    expect(checkDist(built())).toEqual([]);
  });

  test("names a value missing from one entry and one the list does not hold", () => {
    const root = built({
      cjs: "exports.one = 1;",
      esm: "export const one = 1, two = 2, more = 3;",
    });
    expect(checkDist(root)).toEqual([`${CJS_ENTRY}: missing two`, `${ESM_ENTRY}: unlisted more`]);
  });

  test("reports an entry Node cannot load", () => {
    const [problem, ...rest] = checkDist(built({ esm: `export * from "./absent.js";` }));
    expect(problem).toContain(`Node could not load ${ESM_ENTRY}`);
    expect(rest).toEqual([]);
  });

  test("reports a build-machine path in the bundle", () => {
    const cjs = `exports.one = 1; exports.two = "file:///home/runner/work/x.js";`;
    expect(checkDist(built({ cjs }))).toEqual([
      `${CJS_ENTRY}: embeds the build-machine path file:///home/runner/work/x.js`,
    ]);
  });

  test("refuses a list that would let any package pass", () => {
    expect(checkDist(built({ surface: "Shape type\n" }))).toEqual([
      `${SURFACE_FILE} lists no value names`,
    ]);
  });
});

test("valueNames reads a checkout with CRLF line ends", () => {
  expect(valueNames("A type\r\nb value\r\n")).toEqual(["b"]);
});

test("embeddedFileUrls finds nothing in a clean bundle", () => {
  expect(embeddedFileUrls("const url = import.meta.url;")).toEqual([]);
});
