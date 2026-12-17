import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { countUsers } from "@/lib/organizations";
import { SSO_ERRORS, type SsoError } from "@/lib/sso-policy";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/dashboard");
  if ((await countUsers()) === 0) redirect("/setup");
  const { next, sso_error } = await searchParams;
  const ssoError = typeof sso_error === "string" && sso_error in SSO_ERRORS ? SSO_ERRORS[sso_error as SsoError] : null;
  const nextPath = typeof next === "string" ? next : "";

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="text-muted-foreground mt-1 text-sm">Sign in to your Jalon workspace.</p>
      {ssoError && (
        <p role="alert" className="border-danger/30 bg-danger/8 text-danger mt-6 rounded-lg border px-3 py-2 text-sm">
          {ssoError}
        </p>
      )}
      <ActionForm action={loginAction} className="mt-8 grid gap-4">
        <input type="hidden" name="next" value={nextPath} />
        <FormField
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
          autoFocus
        />
        <FormField name="password" label="Password" type="password" autoComplete="current-password" required />
        <SubmitButton className="mt-2 w-full" size="lg" pendingText="Signing in…">
          Sign in
        </SubmitButton>
      </ActionForm>
      {env.ssoAvailable && (
        <>
          <div className="text-muted-foreground my-6 flex items-center gap-3 text-xs">
            <span className="bg-border h-px flex-1" /> or <span className="bg-border h-px flex-1" />
          </div>
          <Link
            href={nextPath ? `/login/sso?next=${encodeURIComponent(nextPath)}` : "/login/sso"}
            className="border-input hover:bg-muted/60 flex h-11 w-full items-center justify-center gap-2 rounded-lg border text-sm font-medium transition"
          >
            <KeyRound className="size-4" /> Sign in with SSO
          </Link>
        </>
      )}
      {env.allowSignup && (
        <p className="text-muted-foreground mt-6 text-center text-sm">
          New to Jalon?{" "}
          <Link href="/signup" className="text-primary font-medium hover:underline">
            Create an account
          </Link>
        </p>
      )}
    </>
  );
}
