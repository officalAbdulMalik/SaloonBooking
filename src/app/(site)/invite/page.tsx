import type { Metadata } from "next";
import { answerInvite } from "@/actions/customer";
import { ActionForm, Submit } from "@/components/submit";
import { Avatar, Empty, LinkButton } from "@/components/ui";
import { invitesFor, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Join a salon" };

export default async function Invite() {
  const user = await requireUser("/invite");
  const list = await invitesFor(user.email);
  return (
    <main id="main" className="wrap flex max-w-[640px] flex-col gap-6 py-12 pb-20">
      <h1 className="text-[clamp(34px,4.4vw,48px)]">Join a salon</h1>
      {list.map((i) => (
        <section key={i.stylistId} className="card flex flex-col gap-5 p-6">
          <div className="flex items-center gap-4"><Avatar name={i.salon.name} photo={i.salon.photo} size={60} /><div><h2 className="text-2xl">{i.salon.name}</h2><p className="text-muted">Invited you as {i.stylist}</p></div></div>
          <p>You’ll see your own day, book people in, and block time. The salon keeps its settings, reports and client list to itself.</p>
          <ActionForm action={answerInvite} label={`Join ${i.salon.name}`} className="flex flex-wrap gap-2"><input type="hidden" name="id" value={i.stylistId} /><Submit name="join" value="yes">Join the team</Submit><Submit kind="ghost" name="join" value="no">No thanks</Submit></ActionForm>
        </section>
      ))}
      {!list.length && <div className="card px-6"><Empty title="No invitations for this email"><p>You’re signed in as {user.email}. If the salon used another address, sign out and use that one.</p><LinkButton kind="line" href="/you">Your profile</LinkButton></Empty></div>}
    </main>
  );
}
