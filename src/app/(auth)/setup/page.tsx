import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { countUsers } from "@/lib/organizations";
import { SignupForm } from "../signup-form";

export const metadata: Metadata = { title: "Set up your instance" };

/** First-run wizard: only reachable while the instance has no users. */
export default async function SetupPage() {
  if ((await countUsers()) > 0) redirect("/login");

  return (
    <>
      <div className="bg-accent text-accent-foreground mb-4 inline-flex size-10 items-center justify-center rounded-xl">
        <ShieldCheck className="size-5" />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">Set up your Jalon instance</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Create the first administrator account. This user will also be able to manage the whole instance from the admin console.
      </p>
      <SignupForm cta="Create administrator" orgPlaceholder="IT Operations" />
    </>
  );
}
