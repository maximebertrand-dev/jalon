import { Shield } from "lucide-react";
import { AdminTabs } from "./admin-tabs";
import { requirePlatformAdmin } from "@/lib/auth/dal";
import { env } from "@/lib/env";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requirePlatformAdmin();
  return (
    <>
      <div className="mb-6 flex items-center gap-3">
        <span className="bg-foreground text-background flex size-10 items-center justify-center rounded-xl">
          <Shield className="size-5" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin console</h1>
          <p className="text-muted-foreground text-sm">
            {env.isSaas ? "Platform operations for the Jalon cloud." : "Instance administration."} Edition:{" "}
            <span className="font-medium">{env.JALON_EDITION}</span>
          </p>
        </div>
      </div>
      <AdminTabs />
      {children}
    </>
  );
}
