import { LinkButton, Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="wrap flex min-h-dvh flex-col py-6">
      <Logo />
      <div className="flex flex-1 flex-col items-start justify-center gap-5"><h1 className="text-[clamp(36px,5vw,60px)]">Nothing booked here.</h1><p className="text-lg text-muted">The page may have moved, or the link is missing a piece.</p><LinkButton href="/find">Find a time</LinkButton></div>
    </main>
  );
}
