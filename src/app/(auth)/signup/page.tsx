import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { countUsers } from "@/lib/organizations";
import { SignupForm } from "../signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage() {
  if (await getSession()) redirect("/dashboard");
  if ((await countUsers()) === 0) redirect("/setup");
  if (!env.allowSignup) redirect("/login");

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Ship projects, not spreadsheets</h1>
      <p className="text-muted-foreground mt-1 text-sm">Free forever for small teams. No credit card required.</p>
      <SignupForm cta="Create account" orgPlaceholder="Acme Inc." />
      <p className="text-muted-foreground mt-6 text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-primary font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
