import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { countUsers } from "@/lib/organizations";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/dashboard");
  if ((await countUsers()) === 0) redirect("/setup");
  const { next } = await searchParams;

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="text-muted-foreground mt-1 text-sm">Sign in to your Jalon workspace.</p>
      <ActionForm action={loginAction} className="mt-8 grid gap-4">
        <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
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
