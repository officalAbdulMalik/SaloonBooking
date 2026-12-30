"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Side } from "@/db/schema";
import { PhotoField } from "./photo-form";
import { ActionForm, Submit } from "./submit";

type State = { error?: string; ok?: string };
export type ChatLine = { id: string; side: Side; body: string; photo: string | null; at: string };

/** Both sides of a conversation use this. It looks for new messages every few seconds while the page is in view. */
export function ChatBox({ id, side, lines, action, other }: { id: string; side: Side; lines: ChatLine[]; action: (s: State, f: FormData) => Promise<State>; other: string }) {
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const newest = lines.at(-1)?.id;
  useEffect(() => {
    const box = end.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [newest]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 6000);
    return () => clearInterval(t);
  }, [router]);
  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div ref={end} role="log" aria-label={`Messages with ${other}`} tabIndex={0} className="flex h-[min(56vh,520px)] flex-col gap-2.5 overflow-y-auto rounded-xl bg-ground p-4">
        {!lines.length && <p className="m-auto max-w-[280px] text-center text-muted">No messages yet. Say hello, or ask what you need to know.</p>}
        {lines.map((m) => (
          <div key={m.id} className={`flex max-w-[82%] flex-col gap-1 ${m.side === side ? "items-end self-end" : "self-start"} ${m === lines[0] ? "mt-auto" : ""}`}>
            {m.photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <a href={m.photo} target="_blank"><img src={m.photo} alt={`Photo from ${m.side === side ? "you" : other}`} className="max-h-64 max-w-[220px] rounded-2xl object-cover" /></a>
            )}
            {m.body && <p className={`whitespace-pre-line break-words rounded-2xl px-4 py-2.5 [overflow-wrap:anywhere] ${m.side === side ? "bg-ink text-white" : "border border-line bg-white"}`}><span className="sr-only">{m.side === side ? "You: " : `${other}: `}</span>{m.body}</p>}
            <span className="px-1 text-[13px] text-muted">{m.at}</span>
          </div>
        ))}
      </div>
      <ActionForm action={action} label="Send a message" clear quiet className="flex flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        <div className="flex items-end gap-2">
          <PhotoField label="Add a photo" compact />
          <textarea
            name="body" rows={2} maxLength={2000} aria-label="Your message" placeholder={`Write to ${other}`} className="field h-auto flex-1 py-3"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          />
          <Submit className="min-h-[50px]" busy="Sending…">Send</Submit>
        </div>
      </ActionForm>
    </div>
  );
}
