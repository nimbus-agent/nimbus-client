/** An array reply read item by item, for both `oncall.*` guards. */

import { arr } from "../validate.js";

export function list<T>(method: string, v: unknown, each: (item: unknown) => T): T[] {
  return arr(method, v).map(each);
}
