"use client";

import { Loader2 } from "lucide-react";
import { createContext, use, useActionState, useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { idle, type ActionState } from "@/lib/action";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

const FormStateContext = createContext<ActionState>(idle);

/**
 * Progressive-enhancement form bound to a Server Action. Shows toasts for
 * success/error and exposes field errors to <FormField> children.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  onSuccess,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (state: ActionState) => void;
}) {
  const [state, formAction] = useActionState(action, idle);
  const ref = useRef<HTMLFormElement>(null);
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok) {
      if (state.message) toast.success(state.message);
      if (resetOnSuccess) ref.current?.reset();
      onSuccessRef.current?.(state);
    }
  }, [state, resetOnSuccess]);

  return (
    <FormStateContext value={state}>
      <form ref={ref} action={formAction} className={className} noValidate>
        {children}
      </form>
    </FormStateContext>
  );
}

export function useFormState() {
  return use(FormStateContext);
}

export function FormField({
  name,
  label,
  hint,
  className,
  children,
  ...inputProps
}: { name: string; label: string; hint?: ReactNode; className?: string; children?: ReactNode } & ComponentProps<"input">) {
  const state = useFormState();
  const error = state.fieldErrors?.[name];
  return (
    <Field label={label} htmlFor={name} hint={hint} error={error} className={className}>
      {children ?? <Input id={name} name={name} aria-invalid={Boolean(error) || undefined} {...inputProps} />}
    </Field>
  );
}

export function SubmitButton({ children, pendingText, ...props }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending && <Loader2 className="animate-spin" />}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}
