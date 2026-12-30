import { cancelMine } from "@/actions/customer";
import type { BookingStatus } from "@/db/schema";
import { ActionForm, Submit } from "./submit";
import { button, Tag } from "./ui";
import { Icon } from "./icon";

export const STATUS: Record<BookingStatus, [string, "ok" | "warn" | "quiet"]> = {
  unpaid: ["Waiting for payment", "warn"],
  pending: ["Waiting for the salon", "warn"],
  confirmed: ["Confirmed", "ok"],
  arrived: ["In the chair", "ok"],
  done: ["Finished", "quiet"],
  no_show: ["Missed", "warn"],
  cancelled: ["Cancelled", "quiet"],
};
export const StatusTag = ({ status }: { status: BookingStatus }) => <Tag tone={STATUS[status][1]}>{STATUS[status][0]}</Tag>;

export const Directions = ({ salon }: { salon: { name: string; address: string } }) => (
  <a className={button("line")} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${salon.name}, ${salon.address}`)}`}>
    <Icon name="pin" size={18} />Directions
  </a>
);

export const CancelForm = ({ refCode, late, keeps, whole }: { refCode: string; late: boolean; keeps?: string; whole?: string }) => (
  <ActionForm action={cancelMine} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="ref" value={refCode} />
    <Submit kind="ghost" busy="Cancelling…" confirm={late ? `It’s past the salon’s cut-off, so this counts as a late cancellation${keeps ? ` and they keep your ${keeps} deposit${whole === keeps ? "" : ". The rest goes back to your card"}` : ""}. Cancel anyway?` : `Cancel this booking?${whole ? ` Your ${whole}${whole === keeps ? " deposit" : ""} goes back to your card.` : ""}`}>Cancel booking</Submit>
  </ActionForm>
);
