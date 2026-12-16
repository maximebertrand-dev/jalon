"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-20 text-center">
      <span className="bg-danger/12 text-danger flex size-12 items-center justify-center rounded-xl">
        <AlertTriangle className="size-6" />
      </span>
      <h2 className="mt-4 font-semibold">Something went wrong</h2>
      <p className="text-muted-foreground mt-1 max-w-sm text-sm">
        The action could not be completed. You may not have permission, or the service is temporarily unavailable.
      </p>
      {error.digest && <p className="text-muted-foreground mt-2 font-mono text-xs">Reference: {error.digest}</p>}
      <Button onClick={reset} variant="outline" className="mt-6">
        <RotateCcw /> Try again
      </Button>
    </div>
  );
}
