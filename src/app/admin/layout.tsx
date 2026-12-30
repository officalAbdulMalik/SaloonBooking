import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import { Avatar } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireAdmin();
  return (
    <Shell
      dark
      items={[["Overview", "/admin", "grid"], ["Salons", "/admin/salons", "store"], ["Payments", "/admin/payments", "card"], ["Customers", "/admin/customers", "users"], ["Reviews", "/admin/reviews", "star"], ["Messages", "/admin/messages", "mail"], ["Categories", "/admin/categories", "cut"], ["Settings", "/admin/settings", "gear"]]}
      who={<div className="flex items-center gap-3 border-t border-white/15 pt-4"><Avatar name={user.name || user.email} photo={user.photo} size={40} /><span className="min-w-0 text-[15px]"><strong className="block truncate font-semibold">{user.name || user.email}</strong><span className="text-sm text-[#c2c7c3]">Platform admin</span></span></div>}
    >
      {children}
    </Shell>
  );
}
