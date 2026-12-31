import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import * as entry from "../src/index.ts";
import {
  ENTRY_FILE,
  formatSurface,
  readSurface,
  SURFACE_FILE,
  writeSurface,
} from "./api-surface.ts";

const ROOT = join(import.meta.dir, "..");
const listed = readFileSync(join(ROOT, SURFACE_FILE), "utf8").replaceAll("\r\n", "\n");
const lines = listed.split("\n").filter((line) => line !== "");
const source = readSurface(join(ROOT, ENTRY_FILE));

describe("the public surface", () => {
  // A removal breaks consumers; an addition is deliberate and listed: `bun run api:surface`.
  test("no listed name is gone from the source", () => {
    const now = new Set(formatSurface(source).split("\n"));
    expect(lines.filter((line) => !now.has(line))).toEqual([]);
  });

  test("no exported name is missing from the list", () => {
    const known = new Set(lines);
    const added = [...source].map(([name, kind]) => `${name} ${kind}`);
    expect(added.filter((line) => !known.has(line))).toEqual([]);
  });

  test("the list is exactly what `bun run api:surface` writes", () => {
    expect(listed).toBe(formatSurface(source));
  });

  test("its value names are the entry's runtime keys", () => {
    const values = lines.filter((l) => l.endsWith(" value")).map((l) => l.split(" ")[0]);
    expect(Object.keys(entry).sort()).toEqual(values.sort() as string[]);
  });
});

describe("the surface reader", () => {
  const read = (files: Record<string, string>) =>
    readSurface(join("src", "index.ts"), (path) => {
      const text = files[path.replaceAll("\\", "/")];
      if (text === undefined) throw new Error(`no such file: ${path}`);
      return text;
    });

  test("follows star re-exports and marks types", () => {
    const surface = read({
      "src/index.ts": `
        // a comment; with a semicolon
        export * from "./public/a.js";
        export type * from "./public/t.js";
      `,
      "src/public/a.ts": `/** Doc; */ export { one, type Two } from "../a.js";
        export type { Three } from "../b.js";`,
      "src/public/t.ts": `export { Four } from "some-package";`,
    });
    expect(formatSurface(surface)).toBe("Four type\nThree type\nTwo type\none value\n");
  });

  test("a comment hides no export", () => {
    const surface = read({
      "src/index.ts": `// the files under src/*
        export type { Hidden } from "./a.js"; // not */ a comment's end
        /** A block; with // two slashes */
        export { shown } from "./b.js";`,
    });
    expect(formatSurface(surface)).toBe("Hidden type\nshown value\n");
  });

  test.each([
    `export const one = 1;`,
    `export default one;`,
    `export * as all from "./a.js";`,
    `export * from "some-package";`,
    `export { one as two } from "./a.js";`,
    `export { one };`,
    `import { one } from "./a.js";`,
  ])("refuses a form it does not know: %s", (statement) => {
    expect(() => read({ "src/index.ts": statement })).toThrow(/unknown export/);
  });

  test("refuses a name that two files export", () => {
    const twice = `export { one } from "./a.js";\nexport { one } from "./b.js";`;
    expect(() => read({ "src/index.ts": twice })).toThrow('"one" is exported twice');
  });
});

describe("writeSurface", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  test("writes the list of the tree it is given", () => {
    const root = mkdtempSync(join(tmpdir(), "nimbus-client-surface-"));
    dirs.push(root);
    mkdirSync(join(root, "src"));
    mkdirSync(join(root, "docs"));
    writeFileSync(join(root, ENTRY_FILE), `export { b, type A } from "./x.js";\n`);
    expect(writeSurface(root)).toBe(2);
    expect(readFileSync(join(root, SURFACE_FILE), "utf8")).toBe("A type\nb value\n");
  });
});
