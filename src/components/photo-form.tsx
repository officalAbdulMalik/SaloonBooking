"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Icon } from "./icon";
import { FormError } from "./submit";
import { Button } from "./ui";

type State = { error?: string; ok?: string };

/** Phone photos are often over 5 MB, so make them smaller before they are sent. */
async function smaller(file: File, size = 1800): Promise<File> {
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, size / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const pen = c.getContext("2d")!;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, c.width, c.height);
    pen.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // the server says what is wrong with it
  }
}

export function PhotoForm({ action, spot, label, remove, removeLabel = "Remove" }: { action: (s: State, f: FormData) => Promise<State>; spot: string; label?: string; remove?: string; removeLabel?: string }) {
  const [state, send, pending] = useActionState(action, {});
  const [reading, setReading] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const busy = pending || reading;
  const go = (data: Record<string, string | File>) => {
    const f = new FormData();
    f.set("spot", spot);
    for (const [k, v] of Object.entries(data)) f.set(k, v);
    startTransition(() => send(f));
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {label && (
          <>
            <input
              ref={pick} type="file" accept="image/*" aria-label={label} className="sr-only" tabIndex={-1}
              onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setReading(true); const photo = await smaller(file); setReading(false); go({ photo }); }}
            />
            <Button kind="line" disabled={busy} onClick={() => pick.current?.click()}>{busy ? "Uploading…" : label}</Button>
          </>
        )}
        {remove && <Button kind="ghost" className="!px-3" disabled={busy} aria-label={removeLabel} onClick={() => { if (window.confirm("Remove this photo?")) go({ remove }); }}>Remove</Button>}
      </div>
      <FormError>{state.error}</FormError>
    </div>
  );
}

/** A photo that goes along with the rest of a form, such as a review or a message. */
export function PhotoField({ label, compact = false }: { label: string; compact?: boolean }) {
  const pick = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const form = pick.current?.form;
    const clear = () => setShown(null);
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);
  useEffect(() => () => { if (shown) URL.revokeObjectURL(shown); }, [shown]);
  return (
    <>
      <input
        ref={pick} type="file" name="photo" accept="image/*" aria-label={label} className="sr-only" tabIndex={-1}
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          if (!file) return setShown(null);
          setReading(true);
          const photo = await smaller(file);
          const box = new DataTransfer();
          box.items.add(photo);
          input.files = box.files;
          setShown(URL.createObjectURL(photo));
          setReading(false);
        }}
      />
      {shown ? (
        <span className="inline-flex flex-none items-center gap-2">
          {/* A picture from this computer, which the image service can't reach. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown} alt="The photo you chose" className={`${compact ? "size-[50px]" : "h-24 w-20"} rounded-lg object-cover`} />
          <Button kind="ghost" className="!px-2" onClick={() => { if (pick.current) pick.current.value = ""; setShown(null); }}>Remove</Button>
        </span>
      ) : compact ? (
        <button type="button" aria-label={label} disabled={reading} onClick={() => pick.current?.click()} className="grid size-[50px] flex-none place-items-center rounded-[10px] border border-edge hover:border-ink"><Icon name="plus" /></button>
      ) : (
        <button type="button" disabled={reading} onClick={() => pick.current?.click()} className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-dash font-semibold hover:border-ink"><Icon name="plus" size={18} />{reading ? "One moment…" : label}</button>
      )}
    </>
  );
}
