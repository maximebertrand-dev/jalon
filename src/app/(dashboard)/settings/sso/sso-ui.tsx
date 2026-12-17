"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { saveSsoConnectionAction, setBreakGlassAction, setLocalLoginAction, setSsoEnforcedAction } from "@/actions/sso";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { Switch } from "@/components/ui/overlays";
import { Field, Select } from "@/components/ui/primitives";
import type { ActionState } from "@/lib/action";

type Connection = {
  issuer: string;
  clientId: string;
  allowedDomains: string[];
  defaultRole: "member" | "admin" | "owner";
  enabled: boolean;
} | null;

export function ConnectionForm({ connection, disabled }: { connection: Connection; disabled: boolean }) {
  return (
    <ActionForm action={saveSsoConnectionAction} className="grid gap-4 sm:grid-cols-2">
      <FormField
        name="issuer"
        label="Issuer URL"
        defaultValue={connection?.issuer}
        placeholder="https://sso.example.com/realms/acme"
        hint="Keycloak: …/realms/<realm> · Google: https://accounts.google.com · Entra ID: https://login.microsoftonline.com/<tenant id>/v2.0"
        className="sm:col-span-2"
        disabled={disabled}
        required
      />
      <FormField name="clientId" label="Client ID" defaultValue={connection?.clientId} disabled={disabled} required />
      <FormField
        name="clientSecret"
        label="Client secret"
        type="password"
        autoComplete="off"
        placeholder={connection ? "Unchanged" : ""}
        hint={connection ? "Leave empty to keep the current secret." : "Stored encrypted."}
        disabled={disabled}
      />
      <FormField
        name="allowedDomains"
        label="Allowed e-mail domains"
        defaultValue={connection?.allowedDomains.join(", ")}
        placeholder="acme.fr, acme.com"
        hint="Only these addresses can sign in. New people get an account on their first sign-in."
        disabled={disabled}
        required
      />
      <Field label="Role of new people" htmlFor="defaultRole">
        <Select
          id="defaultRole"
          name="defaultRole"
          defaultValue={connection?.defaultRole === "admin" ? "admin" : "member"}
          disabled={disabled}
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </Select>
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={connection?.enabled ?? true}
          disabled={disabled}
          className="accent-primary size-4"
        />
        Show “Sign in with SSO” for these domains
      </label>
      {!disabled && (
        <div className="flex justify-end sm:col-span-2">
          <SubmitButton pendingText="Checking the provider…">{connection ? "Save" : "Connect"}</SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}

function useToggle(action: (value: boolean) => Promise<ActionState>) {
  const [pending, start] = useTransition();
  const run = (value: boolean) =>
    start(async () => {
      const result = await action(value);
      if (result.error) toast.error(result.error);
      else if (result.message) toast.success(result.message);
    });
  return { pending, run };
}

export function EnforceSwitch({ checked, disabled }: { checked: boolean; disabled: boolean }) {
  const { pending, run } = useToggle(setSsoEnforcedAction);
  return <Switch aria-label="Require single sign-on" checked={checked} disabled={disabled || pending} onCheckedChange={run} />;
}

export function BreakGlassSwitch({ checked, disabled }: { checked: boolean; disabled: boolean }) {
  const { pending, run } = useToggle(setBreakGlassAction);
  return <Switch aria-label="Emergency password access" checked={checked} disabled={disabled || pending} onCheckedChange={run} />;
}

export function LocalLoginSwitch({
  userId,
  name,
  checked,
  disabled,
}: {
  userId: string;
  name: string;
  checked: boolean;
  disabled: boolean;
}) {
  const { pending, run } = useToggle((value) => setLocalLoginAction(userId, value));
  return (
    <Switch
      aria-label={`Emergency password access for ${name}`}
      checked={checked}
      disabled={disabled || pending}
      onCheckedChange={run}
    />
  );
}
