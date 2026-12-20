import { resolve } from "node:path";

export function loadLocalEnv(cwd = process.cwd()) {
  try {
    process.loadEnvFile(resolve(cwd, ".env.local"));
  } catch (error) {
    // CI and local shells can supply all variables directly.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
