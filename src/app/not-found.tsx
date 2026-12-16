import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
      <LogoMark className="size-10" />
      <p className="text-primary mt-6 font-mono text-sm">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">This page is down… permanently.</h1>
      <p className="text-muted-foreground mt-2 text-sm">The page you&apos;re looking for doesn&apos;t exist or was moved.</p>
      <Button asChild className="mt-6">
        <Link href="/dashboard">Back to dashboard</Link>
      </Button>
    </div>
  );
}
