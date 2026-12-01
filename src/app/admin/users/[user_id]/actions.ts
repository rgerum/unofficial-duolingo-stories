"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { fetchAuthMutation } from "@/lib/auth-server";
import { api } from "@convex/_generated/api";

const OkSchema = z.literal("ok");

const SetActivatedInput = z.object({
  id: z.number(),
  activated: z
    .union([z.boolean(), z.number()])
    .transform((v) => (typeof v === "number" ? v !== 0 : v)),
});

const SetWriteInput = z.object({
  id: z.number(),
  write: z
    .union([z.boolean(), z.number()])
    .transform((v) => (typeof v === "number" ? v !== 0 : v)),
});

const DeleteUserInput = z.object({ id: z.number() });

export async function setUserActivatedAction(input: unknown) {
  const parsed = SetActivatedInput.parse(input);
  await fetchAuthMutation(api.adminData.setAdminUserActivated, {
    id: parsed.id,
    activated: parsed.activated,
  });
  return OkSchema.parse("ok");
}

export async function setUserWriteAction(input: unknown) {
  const parsed = SetWriteInput.parse(input);
  await fetchAuthMutation(api.adminData.setAdminUserWrite, {
    id: parsed.id,
    write: parsed.write,
  });
  return OkSchema.parse("ok");
}

export async function setUserDeleteAction(input: unknown) {
  const parsed = DeleteUserInput.parse(input);
  await fetchAuthMutation(api.adminData.setAdminUserDelete, {
    id: parsed.id,
  });
  return OkSchema.parse("ok");
}

const ResetPasswordInput = z.object({ id: z.number() });

// Unambiguous characters only (no 0/O, 1/l/I) so the password can be read
// aloud or retyped without mistakes. 16 chars from 55 symbols ≈ 92 bits.
const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

function generateSecurePassword() {
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let group = "";
    for (let i = 0; i < 4; i++) {
      group += PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)];
    }
    groups.push(group);
  }
  return groups.join("-");
}

export async function resetUserPasswordAction(input: unknown) {
  const parsed = ResetPasswordInput.parse(input);
  const password = generateSecurePassword();
  await fetchAuthMutation(api.adminData.setAdminUserPassword, {
    id: parsed.id,
    password,
  });
  return { password };
}
