import { SiteHeader, Page } from "@/components/site";
import { getDb } from "@/db";
import { unread } from "@/lib/chat";
import { currentUser, mySalon } from "@/lib/auth";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const user = await currentUser();
  const panel = !user ? undefined : user.role === "admin" ? { href: "/admin", label: "Admin panel" } : (await mySalon(user.id)) ? { href: "/panel", label: "Salon panel" } : undefined;
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader user={user} panel={panel} unread={user ? await unread(await getDb(), { userId: user.id }) : 0} />
      <Page>
        <div className="flex-1">{children}</div>
      </Page>
    </div>
  );
}
