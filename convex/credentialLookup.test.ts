/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { createAuth } from "./betterAuth/auth";
import betterAuthSchema from "./betterAuth/schema";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const betterAuthModules = import.meta.glob("./betterAuth/**/*.ts");

test("username sign-in can look up credentials without scanning accounts", async () => {
  const t = convexTest(schema, modules);
  t.registerComponent("betterAuth", betterAuthSchema, betterAuthModules);

  // A missing credential forces an unindexed lookup to scan the entire table.
  const warn = vi.spyOn(console, "warn");
  try {
    const account = await t.run(async (ctx) => {
      const { internalAdapter } = await createAuth(ctx).$context;
      return internalAdapter.findCredentialAccount("example");
    });
    expect(account).toBeNull();
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining('Querying without an index on table "account"'),
    );
  } finally {
    warn.mockRestore();
  }
});
