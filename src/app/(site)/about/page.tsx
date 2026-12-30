import type { Metadata } from "next";
import { Ribbon, type Piece } from "@/components/ribbon";
import { Footer } from "@/components/site";
import { LinkButton, Photo } from "@/components/ui";

export const metadata: Metadata = { title: "About" };
const p = (a: number, b: number, kind: Piece["kind"]): Piece => ({ start: a * 60, end: b * 60, kind });
const IDEAS: [string, string, Piece[]][] = [
  ["The day is the menu", "Most booking pages hide a salon behind a list of times. We draw the whole day, so you see what’s really open.", [p(9, 10.5, "open"), p(12, 14, "open"), p(16, 19, "open")]],
  ["Nobody waits on a phone", "Clients move themselves. Salons get their hands back for hair.", [p(10, 12, "wait"), p(14, 16, "mine"), p(17, 19, "open")]],
  ["Empty minutes help someone", "A cancelled cut or a developing colour is room for the next person. We offer it before it’s gone.", [p(9, 11, "mine"), p(11, 12, "open"), p(12, 15, "mine"), p(15.5, 16.5, "open"), p(16.5, 19, "mine")]],
];

export default function About() {
  return (
    <main id="main">
      <section className="wrap flex flex-col gap-10 pt-12 sm:pt-20">
        <h1 className="max-w-[960px] text-[clamp(44px,6.2vw,88px)] leading-none">Salon time, shown as it really is.</h1>
        <div className="relative h-[clamp(280px,38vw,520px)] overflow-hidden rounded-2xl"><Photo src="/photos/salon-4.jpg" alt="A bright salon" sizes="1240px" priority /></div>
      </section>
      <section className="wrap flex flex-wrap gap-10 py-20">
        <h2 className="flex-[1_1_260px] text-[clamp(30px,4vw,44px)]">Why we made it</h2>
        <p className="flex-[2_1_480px] text-[22px] leading-normal">A salon’s day is full of small openings: twenty minutes while a colour develops, half an hour after a cancellation. People nearby would love those minutes. They just can’t see them. So we drew the day as one line and let anyone take a piece.</p>
      </section>
      <section className="border-y border-line"><div className="wrap grid gap-10 py-20 md:grid-cols-3">{IDEAS.map(([t, b, pieces]) => <div key={t} className="flex flex-col gap-3.5"><div aria-hidden="true"><Ribbon height={48} pieces={pieces} /></div><h2 className="text-[28px]">{t}</h2><p className="text-[17px] text-muted">{b}</p></div>)}</div></section>
      <section className="wrap flex flex-wrap items-center justify-between gap-6 py-20">
        <h2 className="max-w-[640px] text-[clamp(32px,4.4vw,50px)]">Have a chair to fill, or hair to fix?</h2>
        <div className="flex flex-wrap gap-3"><LinkButton href="/find">Find a time</LinkButton><LinkButton kind="line" href="/list-your-salon">List your salon</LinkButton></div>
      </section>
      <Footer />
    </main>
  );
}
