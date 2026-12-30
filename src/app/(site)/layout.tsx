import { SiteHeader, Page } from "@/components/site";
import { currentUser, mySalon } from "@/lib/auth";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const user = await currentUser();
  const panel = !user ? undefined : user.role === "admin" ? { href: "/admin", label: "Admin panel" } : (await mySalon(user.id)) ? { href: "/panel", label: "Salon panel" } : undefined;
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader user={user} panel={panel} />
      <Page>
        <div className="flex-1">{children}</div>
      </Page>
    </div>
  );
}
