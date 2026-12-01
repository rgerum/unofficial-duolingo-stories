/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, components } from "./_generated/api";
import betterAuthSchema from "./betterAuth/schema";
import { phpbbCheckHash } from "./lib/phpbb";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const betterAuthModules = import.meta.glob("./betterAuth/**/*.ts");

const admin = { role: "admin", userId: "1" };
const NEW_PASSWORD = "Abcd-Efgh-Jkmn-Pqrs";

async function setup({ withCredential }: { withCredential: boolean }) {
  const t = convexTest(schema, modules);
  t.registerComponent("betterAuth", betterAuthSchema, betterAuthModules);
  const authUserId = await t.run(async (ctx) => {
    const now = Date.now();
    const user = (await ctx.runMutation(components.betterAuth.adapter.create, {
      input: {
        model: "user",
        data: {
          name: "maria",
          email: "maria@example.com",
          emailVerified: true,
          createdAt: now,
          updatedAt: now,
          userId: "42",
        },
      },
    })) as { _id: string };
    if (withCredential) {
      await ctx.runMutation(components.betterAuth.adapter.create, {
        input: {
          model: "account",
          data: {
            accountId: user._id,
            providerId: "credential",
            userId: user._id,
            password: "old-hash",
            createdAt: now,
            updatedAt: now,
          },
        },
      });
    }
    for (const token of ["a", "b"]) {
      await ctx.runMutation(components.betterAuth.adapter.create, {
        input: {
          model: "session",
          data: {
            token,
            userId: user._id,
            expiresAt: now + 60_000,
            createdAt: now,
            updatedAt: now,
          },
        },
      });
    }
    return user._id;
  });

  async function state() {
    return t.run(async (ctx) => {
      const accounts = await ctx.runQuery(
        components.betterAuth.adapter.findMany,
        {
          model: "account",
          where: [{ field: "userId", value: authUserId }],
          paginationOpts: { cursor: null, numItems: 10 },
        },
      );
      const sessions = await ctx.runQuery(
        components.betterAuth.adapter.findMany,
        {
          model: "session",
          where: [{ field: "userId", value: authUserId }],
          paginationOpts: { cursor: null, numItems: 10 },
        },
      );
      return {
        accounts: accounts.page as Array<{
          providerId: string;
          password?: string | null;
        }>,
        sessionCount: sessions.page.length,
      };
    });
  }

  return { t, state };
}

describe("setAdminUserPassword", () => {
  test("replaces the password hash and signs the user out", async () => {
    const { t, state } = await setup({ withCredential: true });

    await t.withIdentity(admin).mutation(api.adminData.setAdminUserPassword, {
      id: 42,
      password: NEW_PASSWORD,
    });

    const { accounts, sessionCount } = await state();
    expect(accounts).toHaveLength(1);
    expect(phpbbCheckHash(NEW_PASSWORD, accounts[0].password ?? "")).toBe(true);
    expect(sessionCount).toBe(0);
  });

  test("adds a password login for users without one", async () => {
    const { t, state } = await setup({ withCredential: false });

    await t.withIdentity(admin).mutation(api.adminData.setAdminUserPassword, {
      id: 42,
      password: NEW_PASSWORD,
    });

    const { accounts } = await state();
    expect(accounts).toHaveLength(1);
    expect(accounts[0].providerId).toBe("credential");
    expect(phpbbCheckHash(NEW_PASSWORD, accounts[0].password ?? "")).toBe(true);
  });

  test("rejects non-admins and leaves the password unchanged", async () => {
    const { t, state } = await setup({ withCredential: true });

    await expect(
      t
        .withIdentity({ role: "contributor", userId: "2" })
        .mutation(api.adminData.setAdminUserPassword, {
          id: 42,
          password: NEW_PASSWORD,
        }),
    ).rejects.toThrow("Not authorized");

    const { accounts, sessionCount } = await state();
    expect(accounts[0].password).toBe("old-hash");
    expect(sessionCount).toBe(2);
  });
});
