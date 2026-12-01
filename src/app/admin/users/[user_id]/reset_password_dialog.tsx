"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon, KeyRoundIcon } from "lucide-react";
import Button from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { SpinnerBlue } from "@/components/ui/spinner";
import { copyToClipboard } from "@/lib/copy_to_clipboard";
import { resetUserPasswordAction } from "./actions";

type Step =
  | { kind: "confirm"; error?: string }
  | { kind: "pending" }
  | { kind: "done"; password: string };

export default function ResetPasswordDialog({
  userId,
  userName,
}: {
  userId: number;
  userName: string;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "confirm" });
  const [copied, setCopied] = useState(false);

  function handleOpenChange(next: boolean) {
    // Don't let the dialog close while the reset is in flight.
    if (!next && step.kind === "pending") return;
    setOpen(next);
    if (!next) {
      // Forget the password as soon as the dialog closes.
      setStep({ kind: "confirm" });
      setCopied(false);
    }
  }

  async function resetPassword() {
    setStep({ kind: "pending" });
    try {
      const { password } = await resetUserPasswordAction({ id: userId });
      setStep({ kind: "done", password });
    } catch {
      setStep({
        kind: "confirm",
        error: "Could not reset the password. Please try again.",
      });
    }
  }

  async function copyPassword(password: string) {
    try {
      await copyToClipboard(password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Reset Password
      </Button>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent showCloseButton={step.kind !== "pending"}>
          {step.kind === "done" ? (
            <div className="grid gap-4">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#d7ffb8] text-[#58a700]">
                  <CheckIcon aria-hidden="true" className="size-5" />
                </span>
                <DialogTitle>Password reset</DialogTitle>
              </div>
              <DialogDescription>
                Share this new password with <b>{userName}</b>. It won&apos;t be
                shown again once you close this dialog.
              </DialogDescription>
              <div className="flex items-stretch gap-2">
                <input
                  readOnly
                  aria-label="New password"
                  value={step.password}
                  onFocus={(e) => e.currentTarget.select()}
                  style={{
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
                  }}
                  className="min-w-0 flex-1 rounded-2xl border-2 border-[var(--input-border)] bg-[var(--input-background)] px-4 py-2.5 text-lg tracking-wide text-[var(--text-color)] outline-none"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => copyPassword(step.password)}
                  aria-live="polite"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {copied ? (
                      <CheckIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <CopyIcon aria-hidden="true" className="size-4" />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </span>
                </Button>
              </div>
              <div className="flex justify-end">
                <Button onClick={() => handleOpenChange(false)}>Done</Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#ffdfe0] text-[#ea2b2b]">
                  <KeyRoundIcon aria-hidden="true" className="size-5" />
                </span>
                <DialogTitle>Reset password?</DialogTitle>
              </div>
              <DialogDescription>
                This generates a new random password for <b>{userName}</b>.
              </DialogDescription>
              <ul className="m-0 list-disc pl-5 text-sm text-slate-500">
                <li>Their current password stops working immediately.</li>
                <li>
                  They are signed out everywhere (open tabs may take a few
                  minutes to notice).
                </li>
                <li>
                  You&apos;ll see the new password once, to share with them.
                </li>
              </ul>
              {step.kind === "confirm" && step.error ? (
                <p role="alert" className="m-0 text-sm text-[#ea2b2b]">
                  {step.error}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="secondary"
                  disabled={step.kind === "pending"}
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={step.kind === "pending"}
                  aria-busy={step.kind === "pending"}
                  onClick={resetPassword}
                >
                  <span className="inline-flex items-center gap-2">
                    {step.kind === "pending" ? <SpinnerBlue /> : null}
                    {step.kind === "pending" ? "Resetting…" : "Reset password"}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
