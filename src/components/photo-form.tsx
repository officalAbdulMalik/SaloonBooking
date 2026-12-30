"use client";

import { startTransition, useActionState, useRef, useState } from "react";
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
