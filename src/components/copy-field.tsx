"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function CopyField({ value, className }: { value: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={cn("bg-muted/50 flex items-center gap-2 rounded-lg border py-1 pr-1 pl-3", className)}>
      <code className="min-w-0 flex-1 truncate font-mono text-xs">{value}</code>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="text-muted-foreground hover:bg-card hover:text-foreground rounded-md p-1.5 transition"
        aria-label="Copy to clipboard"
      >
        {copied ? <Check className="text-success size-4" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}
