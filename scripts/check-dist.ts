/**
 * Checks the built package as a consumer loads it: both entries under Node, and no build-machine
 * path in the bundle. Needs `bun run build`; CI runs it, and the release before it publishes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { SURFACE_FILE } from "./api-surface.ts";

export const CJS_ENTRY = "dist/index.cjs";
export const ESM_ENTRY = "dist/index.js";

/** The `value` names of the surface list: what each built entry must export at runtime. */
export function valueNames(surface: string): string[] {
  return surface
    .split(/\r?\n/)
    .filter((line) => line.endsWith(" value"))
    .map((line) => line.slice(0, -" value".length));
}

/**
 * Absolute `file://` URLs in the bundle. 0.7.0 shipped one: a module-scope `import.meta.url` froze
 * the CI runner's path into it, so `require` threw on every other machine. Loading the bundle where
 * it was built cannot show that.
 */
export function embeddedFileUrls(bundle: string): string[] {
  return bundle.match(/file:\/\/\/[\w\-./:@%+]*/g) ?? [];
}

export function keyProblems(
  entry: string,
  expected: readonly string[],
  keys: readonly string[],
): string[] {
  const have = new Set(keys);
  const want = new Set(expected);
  return [
    ...expected.filter((name) => !have.has(name)).map((name) => `${entry}: missing ${name}`),
    ...keys.filter((name) => !want.has(name)).map((name) => `${entry}: unlisted ${name}`),
  ];
}

/** The runtime keys of a built entry, as Node loads it: Bun resolves the sdk differently. */
export function nodeKeys(root: string, entry: string): string[] {
  const path = join(root, entry);
  const commonJs = entry.endsWith(".cjs");
  const load = commonJs
    ? `require(${JSON.stringify(path)})`
    : `await import(${JSON.stringify(pathToFileURL(path).href)})`;
  const result = Bun.spawnSync(
    [
      "node",
      `--input-type=${commonJs ? "commonjs" : "module"}`,
      "-e",
      `process.stdout.write(JSON.stringify(Object.keys(${load})))`,
    ],
    { cwd: root, stdout: "pipe", stderr: "pipe" },
  );
  if (result.exitCode !== 0) {
    throw new Error(`Node could not load ${entry}:\n${result.stderr.toString()}`);
  }
  return JSON.parse(result.stdout.toString()) as string[];
}

/** Everything wrong with the package built under `root`; empty when it is sound. */
export function checkDist(root: string): string[] {
  const expected = valueNames(readFileSync(join(root, SURFACE_FILE), "utf8"));
  if (expected.length === 0) return [`${SURFACE_FILE} lists no value names`];
  const problems = embeddedFileUrls(readFileSync(join(root, CJS_ENTRY), "utf8")).map(
    (url) => `${CJS_ENTRY}: embeds the build-machine path ${url}`,
  );
  for (const entry of [CJS_ENTRY, ESM_ENTRY]) {
    try {
      problems.push(...keyProblems(entry, expected, nodeKeys(root, entry)));
    } catch (e) {
      problems.push(e instanceof Error ? e.message : String(e));
    }
  }
  return problems;
}

if (import.meta.main) {
  const problems = checkDist(join(import.meta.dir, ".."));
  for (const problem of problems) console.error(`::error::${problem}`);
  if (problems.length === 0) console.log("built package OK");
  process.exit(problems.length === 0 ? 0 : 1);
}
