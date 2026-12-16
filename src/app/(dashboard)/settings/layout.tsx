import { PageHeader } from "@/components/ui/primitives";

export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Settings" description="Manage your organization, team and integrations." />
      {children}
    </div>
  );
}
