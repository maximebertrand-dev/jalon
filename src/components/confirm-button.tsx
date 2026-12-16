"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlays";

/** Destructive action guarded by a confirmation dialog. */
export function ConfirmButton({
  action,
  title,
  description,
  confirmLabel = "Delete",
  children,
  variant = "outline",
  size = "md",
}: {
  action: () => Promise<unknown>;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  children: ReactNode;
  variant?: "outline" | "destructive" | "ghost";
  size?: "sm" | "md" | "icon-sm";
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size} className={variant === "outline" ? "text-danger hover:text-danger" : undefined}>
          {children}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={description}>
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                try {
                  await action();
                  setOpen(false);
                } catch {
                  toast.error("Something went wrong. You may not have permission for this action.");
                }
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Fires a server action without confirmation, with pending state. */
export function ActionButton({
  action,
  children,
  variant = "outline",
  size = "md",
  successMessage,
}: {
  action: () => Promise<unknown>;
  children: ReactNode;
  variant?: "outline" | "ghost" | "secondary" | "default";
  size?: "sm" | "md";
  successMessage?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = (await action()) as { ok?: boolean; error?: string; message?: string } | undefined;
          if (result?.error) toast.error(result.error);
          else if (result?.message || successMessage) toast.success(result?.message ?? successMessage);
        })
      }
    >
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}
