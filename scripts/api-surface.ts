/**
 * The public surface of the package as a sorted list of `<name> <value|type>`, read from the
 * entry's source. `bun run api:surface` writes it to `docs/api-surface.txt`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type SurfaceKind = "value" | "type";

export const SURFACE_FILE = "docs/api-surface.txt";
export const ENTRY_FILE = "src/index.ts";

const STAR = /^export( type)? \* from "(\.[^"]+)\.js"$/;
const LIST = /^export( type)? \{([^{}]*)\} from "[^"]+"$/;
const ITEM = /^(type )?([A-Za-z_$][\w$]*)$/;

interface Exported {
  readonly name: string;
  readonly kind: SurfaceKind;
}

/** The statements of a file that holds only exports, without comments and on one line each. */
function statementsOf(source: string): string[] {
  // One pass for both comment forms: a `/*` inside a line comment opens nothing.
  const code = source.replaceAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  return code
    .split(";")
    .map((raw) => raw.trim().replaceAll(/\s+/g, " "))
    .filter((statement) => statement !== "");
}

/** The names of one `export { … } from` statement; any other form is an error. */
function listedIn(statement: string, file: string, typeOnly: boolean): Exported[] {
  const list = LIST.exec(statement);
  if (list === null) throw new Error(`${file}: unknown export form: ${statement}`);
  const items = (list[2] ?? "").split(",").map((part) => part.trim());
  return items
    .filter((item) => item !== "")
    .map((text) => {
      const item = ITEM.exec(text);
      if (item === null) throw new Error(`${file}: unknown export item: ${text}`);
      const isType = typeOnly || list[1] !== undefined || item[1] !== undefined;
      return { name: item[2] ?? "", kind: isType ? "type" : "value" };
    });
}

/**
 * Every name `entry` exports. It reads only explicit export lists and `export * from` a relative
 * file; anything else is an error, so no export can go unlisted.
 */
export function readSurface(
  entry: string,
  readFile: (path: string) => string = (path) => readFileSync(path, "utf8"),
): Map<string, SurfaceKind> {
  const surface = new Map<string, SurfaceKind>();

  const readFileExports = (file: string, typeOnly: boolean): void => {
    for (const statement of statementsOf(readFile(file))) {
      const star = STAR.exec(statement);
      if (star !== null) {
        const target = join(dirname(file), `${star[2] ?? ""}.ts`);
        readFileExports(target, typeOnly || star[1] !== undefined);
        continue;
      }
      for (const { name, kind } of listedIn(statement, file, typeOnly)) {
        // `export *` silently drops a name that two files both export.
        if (surface.has(name)) throw new Error(`${file}: "${name}" is exported twice`);
        surface.set(name, kind);
      }
    }
  };

  readFileExports(entry, false);
  return surface;
}

/** The order of `Array.prototype.sort()`, which does not depend on the machine's language. */
const byCodeUnit = (a: string, b: string): number => Number(a > b) - Number(a < b);

export function formatSurface(surface: ReadonlyMap<string, SurfaceKind>): string {
  return [...surface]
    .map(([name, kind]) => `${name} ${kind}`)
    .sort(byCodeUnit)
    .map((line) => `${line}\n`)
    .join("");
}

/** Rewrites the list under `root` from its source; returns how many names it holds. */
export function writeSurface(root: string): number {
  const surface = readSurface(join(root, ENTRY_FILE));
  writeFileSync(join(root, SURFACE_FILE), formatSurface(surface));
  return surface.size;
}

if (import.meta.main) {
  const count = writeSurface(join(import.meta.dir, ".."));
  console.log(`${SURFACE_FILE}: ${String(count)} names`);
}
