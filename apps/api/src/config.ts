import dotenv from "dotenv";
import { isAbsolute, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// npm runs workspace scripts with apps/api as the working directory, while the
// user configuration and local data belong to the repository root.
dotenv.config({ path: resolve(projectRoot, ".env") });

export function resolveProjectPath(value: string) {
  return isAbsolute(value) ? value : resolve(projectRoot, value);
}
