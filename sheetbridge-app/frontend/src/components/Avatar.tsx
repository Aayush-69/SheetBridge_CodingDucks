const PALETTES = [
  "bg-zinc-900 text-white",
  "bg-rose-600 text-white",
  "bg-emerald-700 text-white",
  "bg-amber-600 text-white",
  "bg-sky-700 text-white",
  "bg-stone-700 text-white",
];

export function Avatar({ name, size = "sm" }: { name: string; size?: "xs" | "sm" | "md" }) {
  const clean = (name || "?").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase();

  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 997;
  }
  const color = PALETTES[hash % PALETTES.length];
  const dims =
    size === "xs"
      ? "h-6 w-6 text-[10px] rounded-md"
      : size === "md"
      ? "h-10 w-10 text-xs rounded-xl"
      : "h-7 w-7 text-[10px] rounded-lg";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-semibold tracking-tight ${dims} ${color}`}
    >
      {initials}
    </span>
  );
}
