import type { ReactNode } from "react";

type Tone = "slate" | "dark" | "indigo" | "emerald" | "amber" | "rose";

const TONES: Record<Tone, string> = {
  slate: "bg-zinc-100 text-zinc-700 border-zinc-200/80",
  dark: "bg-zinc-900 text-white border-zinc-900",
  indigo: "bg-zinc-900/[0.06] text-zinc-900 border-zinc-900/15",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  amber: "bg-amber-50 text-amber-800 border-amber-200/80",
  rose: "bg-rose-50 text-rose-700 border-rose-200/80",
};

export function Badge({ tone = "slate", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
