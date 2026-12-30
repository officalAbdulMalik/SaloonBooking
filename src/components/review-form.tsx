"use client";

import { useState } from "react";
import { review } from "@/actions/customer";
import { REVIEW_TAGS } from "@/lib/looks";
import { ActionForm, Submit } from "./submit";
import { Icon } from "./icon";
import { PhotoField } from "./photo-form";
import { TipField } from "./tip-form";
import { Label } from "./ui";

/** [who] is the stylist, given only when this salon can take a tip. */
export function ReviewForm({ refCode, who }: { refCode: string; who?: string }) {
  const [tip, setTip] = useState("0");
  return (
  <ActionForm action={review} label="Leave a review">
    <input type="hidden" name="ref" value={refCode} />
    <fieldset>
      <legend className="mb-2 font-semibold">How was it?</legend>
      <div className="flex flex-row-reverse justify-end gap-1">
        {[5, 4, 3, 2, 1].map((n) => (
          <label key={n} className="peer cursor-pointer text-edge has-[:checked]:text-open has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-open hover:text-open peer-hover:text-open peer-has-[:checked]:text-open">
            <input type="radio" name="rating" value={n} required className="sr-only" />
            <span className="sr-only">{n} {n === 1 ? "star" : "stars"}</span>
            <Icon name="star" size={40} fill />
          </label>
        ))}
      </div>
    </fieldset>
    <div className="flex flex-wrap gap-2">
      {REVIEW_TAGS.map((t) => (
        <label key={t} className="inline-flex min-h-11 items-center rounded-lg border border-edge px-4 text-[15px] font-semibold has-[:checked]:border-open has-[:checked]:bg-pale has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-open">
          <input type="checkbox" name="tags" value={t} className="sr-only" />{t}
        </label>
      ))}
    </div>
    <Label label="Anything to add?"><textarea name="body" rows={3} maxLength={1000} className="field h-auto py-3" /></Label>
    <PhotoField label="Add a photo" />
    {who && <TipField who={who} onPick={setTip} />}
    <Submit className="self-start">{Number(tip) > 0 ? `Post review and tip $${tip}` : "Post review"}</Submit>
  </ActionForm>
  );
}
