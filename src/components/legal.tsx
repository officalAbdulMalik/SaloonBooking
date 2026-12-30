import type { ReactNode } from "react";
import { settings } from "@/lib/admin";
import { Footer } from "./site";

/** Company details come from the admin settings, so the text never names a company that isn’t there. */
export async function legalNames() {
  const s = await settings();
  return { company: s.companyName || "[COMPANY NAME]", address: s.companyAddress || "[COMPANY ADDRESS]", ready: Boolean(s.companyName && s.companyAddress) };
}

export const Legal = ({ title, updated, ready, sections }: { title: string; updated: string; ready: boolean; sections: [string, ReactNode[]][] }) => (
  <main id="main">
    <article className="wrap flex max-w-[780px] flex-col gap-9 py-12 pb-20 sm:py-16">
      <header><h1 className="text-[clamp(38px,4.6vw,56px)]">{title}</h1><p className="mt-3 text-muted">Last changed {updated}</p></header>
      {!ready && <p className="rounded-xl bg-warn px-5 py-4 text-warnink">This is a draft. The company’s name and address still need adding in the admin settings.</p>}
      {sections.map(([h, ps]) => <section key={h} className="flex flex-col gap-3"><h2 className="text-[26px]">{h}</h2>{ps.map((p, i) => <p key={i} className="text-[17px] text-[#3c403c]">{p}</p>)}</section>)}
    </article>
    <Footer />
  </main>
);
