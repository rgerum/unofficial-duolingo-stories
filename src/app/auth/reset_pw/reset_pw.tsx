"use client";
import React from "react";
import Link from "next/link";
import { useInput } from "@/lib/hooks";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import { SpinnerBlue } from "@/components/ui/spinner";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import {
  authAlertErrorClass,
  authAlertInfoClass,
  authHeadingClass,
  authInlineLinkClass,
  authParagraphClass,
} from "@/components/auth/styles";

export default function ResetPassword() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const errorParam = searchParams.get("error");
  const [state, setState] = React.useState(0);
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  // Guards against a second submit (double click, Enter + click) while a
  // request is in flight; a reset token can only be used once.
  const submittingRef = React.useRef(false);
  const isPending = state === 1;

  const [emailInput, emailInputSetValue] = useInput("");
  const [passwordInput, passwordInputSetValue] = useInput("");

  async function requestReset() {
    if (submittingRef.current) return;
    const emailValidation = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailValidation.test(emailInput)) {
      let msg = "Not a valid email, please try again.";
      setError(msg);
      setState(-1);
      return;
    }

    submittingRef.current = true;
    setState(1);
    try {
      const { error: requestError } = await authClient.requestPasswordReset({
        email: emailInput,
        redirectTo: `${window.location.origin}/auth/reset_pw`,
      });
      if (requestError) {
        setState(-1);
        setError(requestError.message || "An Error occurred.");
        return;
      }
    } catch (e) {
      setState(-1);
      setError("An Error occurred." + e);
      return;
    } finally {
      submittingRef.current = false;
    }
    setMessage(
      "If the account exists an email was sent out with a link to reset the password.",
    );
    setState(2);
  }

  async function resetPassword() {
    if (!token || submittingRef.current) return;
    if (passwordInput.length < 8) {
      setError("Password must be at least 8 characters long.");
      setState(-1);
      return;
    }
    submittingRef.current = true;
    setState(1);
    try {
      const { error: resetError } = await authClient.resetPassword({
        token,
        newPassword: passwordInput,
      });
      if (resetError) {
        setError(resetError.message || "An Error occurred.");
        setState(-1);
        return;
      }
    } catch (e) {
      setError("An Error occurred." + e);
      setState(-1);
      return;
    } finally {
      submittingRef.current = false;
    }
    setState(2);
    setMessage("Your password has been changed. You can now log in.");
  }

  return (
    <>
      <h1 className={authHeadingClass}>Reset Password</h1>
      <p className={authParagraphClass}>
        {token
          ? "Enter your new password."
          : "You forgot your password? We can send you a link to reset it."}
      </p>
      {errorParam && (
        <span className={authAlertErrorClass}>
          {errorParam === "INVALID_TOKEN"
            ? "This reset link is invalid or expired."
            : errorParam}
        </span>
      )}
      {state === -1 && <span className={authAlertErrorClass}>{error}</span>}
      {state === 2 ? (
        <span className={authAlertInfoClass} data-cy="message-confirm">
          {message}
        </span>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void (token ? resetPassword() : requestReset());
          }}
          className="flex flex-col gap-2"
        >
          {token ? (
            <Input
              data-cy="password"
              value={passwordInput}
              onChange={passwordInputSetValue}
              type="password"
              placeholder="Password"
              minLength={8}
            />
          ) : (
            <Input
              data-cy="email"
              value={emailInput}
              onChange={emailInputSetValue}
              type="email"
              name="email"
              placeholder="Email"
            />
          )}
          <Button
            data-cy="submit"
            type="submit"
            variant="primary"
            disabled={isPending}
            aria-busy={isPending}
          >
            {isPending ? <SpinnerBlue /> : token ? "Set Password" : "Send Link"}
          </Button>
        </form>
      )}
      <p className={authParagraphClass}>
        Already have an account?{" "}
        <Link className={authInlineLinkClass} href="/auth/signin">
          Log in
        </Link>
      </p>
    </>
  );
}
