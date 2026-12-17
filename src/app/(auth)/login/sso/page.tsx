import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ssoSignInAction } from "@/actions/auth";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in with SSO" };

export default async function SsoLoginPage({ searchParams }: PageProps<"/login/sso">) {
  if (await getSession()) redirect("/dashboard");
  if (!env.ssoAvailable) redirect("/login?sso_error=unavailable");
  const { next } = await searchParams;

  return (
    <>
      <Link href="/login" className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm">
        <ArrowLeft className="size-4" /> Back
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Single sign-on</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Enter your work e-mail: you will continue with your organization&apos;s identity provider.
      </p>
      <ActionForm action={ssoSignInAction} className="mt-8 grid gap-4">
        <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
        <FormField
          name="email"
          label="Work email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
          autoFocus
        />
        <SubmitButton className="mt-2 w-full" size="lg" pendingText="Redirecting…">
          Continue
        </SubmitButton>
      </ActionForm>
    </>
  );
}
