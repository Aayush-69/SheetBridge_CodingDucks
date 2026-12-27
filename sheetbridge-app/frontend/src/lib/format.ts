import type { CurrencyTotal } from "../types";

export function formatMoney(amount: number, currency = "USD"): string {
  const code = (currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${code} ${(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
}

export function formatCurrencyTotals(totals: CurrencyTotal[] | undefined): string {
  if (!totals || totals.length === 0) return "—";
  return totals
    .map((t) => formatMoney(Number(t.total_value ?? t.total ?? 0), t.currency))
    .join(" · ");
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function entityLabel(entity: "contacts" | "companies" | "deals"): string {
  if (entity === "contacts") return "Contacts";
  if (entity === "companies") return "Companies";
  return "Deals";
}

export function contactFullName(c: { first_name?: string; last_name?: string; email?: string }): string {
  const full = `${c.first_name || ""} ${c.last_name || ""}`.trim();
  return full || c.email || "Unnamed Contact";
}
