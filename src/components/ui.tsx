import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icon";

const KIND = {
  solid: "border-ink bg-ink text-white hover:bg-[#2e322f] disabled:border-edge disabled:bg-edge",
  line: "border-edge bg-white text-ink hover:border-ink disabled:text-muted",
  white: "border-white bg-white text-ink hover:bg-ground",
  ghost: "border-transparent bg-transparent text-ink underline-offset-4 hover:underline",
};
export const button = (kind: keyof typeof KIND = "solid", extra = "") =>
  `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border px-5 text-[15px] font-semibold transition-colors ${KIND[kind]} ${extra}`;

type Look = { kind?: keyof typeof KIND; icon?: IconName };
export const Button = ({ kind, icon, className, children, ...rest }: Look & ComponentProps<"button">) => (
  <button type="button" {...rest} className={button(kind, className)}>
    {icon && <Icon name={icon} size={18} />}
    {children}
  </button>
);
export const LinkButton = ({ kind, icon, className, children, ...rest }: Look & ComponentProps<typeof Link>) => (
  <Link {...rest} className={button(kind, className)}>
    {icon && <Icon name={icon} size={18} />}
    {children}
  </Link>
);

const TAG = { ok: "bg-pale text-deep", warn: "bg-warn text-warnink", quiet: "bg-quiet text-[#4e524e]", ink: "bg-ink text-white" };
export const Tag = ({ tone = "quiet", children }: { tone?: keyof typeof TAG; children: ReactNode }) => (
  <span className={`inline-flex flex-none items-center gap-1 self-start whitespace-nowrap rounded-md px-2.5 py-1 text-[13px] font-semibold ${TAG[tone]}`}>{children}</span>
);

/** Fills whatever box it is put in. */
export const Photo = ({ src, alt = "", pos, sizes = "33vw", priority }: { src: string | null; alt?: string; pos?: string; sizes?: string; priority?: boolean }) =>
  src ? (
    <Image src={src} alt={alt} fill sizes={sizes} preload={priority} className="object-cover" style={{ objectPosition: pos }} />
  ) : (
    <span className="absolute inset-0 flex items-center justify-center bg-quiet text-muted"><Icon name="store" size={24} /></span>
  );

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
export const Avatar = ({ name, photo, size = 40 }: { name: string; photo?: string | null; size?: number }) => (
  <span aria-hidden="true" className="relative inline-flex flex-none items-center justify-center overflow-hidden rounded-full bg-pale font-bold text-deep" style={{ width: size, height: size, fontSize: Math.max(12, size * 0.36) }}>
    {photo ? <Image src={photo} alt="" fill sizes={`${size}px`} className="object-cover" /> : initials(name || "?")}
  </span>
);

export const Logo = ({ light = false, href = "/" }: { light?: boolean; href?: string }) => {
  const c = light ? "#fff" : "#151715";
  return (
    <Link href={href} className={`inline-flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26" className="flex-none">
        <rect x="1" y="4" width="24" height="5" rx="2.500" fill={c} />
        <rect x="1" y="11" width="10" height="5" rx="2.500" fill={c} />
        <rect x="13" y="11" width="12" height="5" rx="2.500" fill={light ? "#a9d8c3" : "#1e6a50"} />
        <rect x="1" y="18" width="24" height="5" rx="2.500" fill={c} />
      </svg>
      SaloonBooking
    </Link>
  );
};

export const Label = ({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) => (
  <label className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
    <span className="text-[15px] font-semibold">{label}</span>
    {children}
    {hint && <span className="text-sm text-muted">{hint}</span>}
  </label>
);

export const Toggle = ({ label, hint, ...rest }: { label: string; hint?: string } & ComponentProps<"input">) => (
  <label className="flex min-h-[60px] items-center gap-4 border-t border-line py-2">
    <span className="flex-1">
      <span className="font-semibold">{label}</span>
      {hint && <span className="block text-[15px] text-muted">{hint}</span>}
    </span>
    <input type="checkbox" {...rest} />
  </label>
);

export const Section = ({ title, right, children, className = "" }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card flex min-w-0 flex-col gap-4 p-5 sm:p-6 ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-[21px]">{title}</h2>
      {right}
    </div>
    {children}
  </section>
);

export const Stats = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
    {items.map(([k, v]) => (
      <div key={k} className="card px-5 py-4">
        <dt className="text-[15px] text-muted">{k}</dt>
        <dd className="text-[28px] font-semibold tracking-tight tabular-nums sm:text-[32px]">{v}</dd>
      </div>
    ))}
  </dl>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="flex flex-col items-start gap-2 py-6">
    <h3 className="text-xl">{title}</h3>
    {children && <div className="flex flex-col items-start gap-3.5 text-muted">{children}</div>}
  </div>
);

export type Column<T> = { head: string; cell: (row: T) => ReactNode; right?: boolean; width?: string };
export function Table<T extends { id: string }>({ columns, rows, min = 640, label }: { columns: Column<T>[]; rows: T[]; min?: number; label: string }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full border-collapse text-[15px]" style={{ minWidth: min }}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.head} scope="col" style={{ width: c.width }} className={`border-b border-edge p-3 text-sm font-semibold text-muted ${c.right ? "text-right" : "text-left"}`}>{c.head}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line last:border-0">
              {columns.map((c, i) => {
                const cls = `p-3 align-middle tabular-nums ${c.right ? "text-right" : "text-left"}`;
                return i === 0 ? <th key={c.head} scope="row" className={`${cls} font-semibold`}>{c.cell(r)}</th> : <td key={c.head} className={cls}>{c.cell(r)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
