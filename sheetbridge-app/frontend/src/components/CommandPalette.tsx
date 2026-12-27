import { useEffect, useRef, useState } from "react";
import {
  Briefcase,
  Building2,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LayoutTemplate,
  Search,
  Users,
  Webhook,
} from "lucide-react";
import type { DrawerTarget, GlobalSearchResponse, NavTab } from "../types";
import { api } from "../lib/api";
import { contactFullName, formatMoney } from "../lib/format";

interface Props {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenDrawer: (target: DrawerTarget) => void;
}

const NAV_ACTIONS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Go to Dashboard", icon: LayoutDashboard },
  { id: "import", label: "Start Excel / CSV Import", icon: FileSpreadsheet },
  { id: "contacts", label: "Open Contacts", icon: Users },
  { id: "companies", label: "Open Companies", icon: Building2 },
  { id: "deals", label: "Open Deals Kanban Board", icon: Briefcase },
  { id: "templates", label: "Manage Mapping Templates", icon: LayoutTemplate },
  { id: "history", label: "View Import History", icon: History },
  { id: "integrations", label: "Open Webhooks & Live Sync", icon: Webhook },
];

export function CommandPalette({ open, onClose, onNavigate, onOpenDrawer }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResponse>({
    contacts: [],
    companies: [],
    deals: [],
  });
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults({ contacts: [], companies: [], deals: [] });
      return;
    }
    window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults({ contacts: [], companies: [], deals: [] });
      return;
    }
    const t = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.globalSearch(query.trim());
        setResults(res);
      } finally {
        setSearching(false);
      }
    }, 150);
    return () => window.clearTimeout(t);
  }, [query, open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filteredNav = NAV_ACTIONS.filter((a) => !q || a.label.toLowerCase().includes(q));
  const hasRecords =
    results.contacts.length > 0 || results.companies.length > 0 || results.deals.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/45 px-4 pt-24 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3.5">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search contacts, companies, deals, or jump to a view..."
            className="flex-1 bg-transparent text-sm text-zinc-950 placeholder-slate-400 outline-none"
          />
          <kbd className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2 text-xs">
          {searching && <div className="px-3 py-2 text-zinc-400">Searching CRM...</div>}

          {results.companies.length > 0 && (
            <div className="mb-2">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Companies
              </div>
              {results.companies.map((co) => (
                <button
                  key={`co-${co.id}`}
                  onClick={() => {
                    onOpenDrawer({ type: "company", id: co.id });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-zinc-100"
                >
                  <span className="flex items-center gap-2.5">
                    <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="font-semibold text-zinc-950">{co.name}</span>
                  </span>
                  <span className="text-[11px] text-zinc-400">{co.domain || co.industry}</span>
                </button>
              ))}
            </div>
          )}

          {results.contacts.length > 0 && (
            <div className="mb-2">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Contacts
              </div>
              {results.contacts.map((ct) => (
                <button
                  key={`ct-${ct.id}`}
                  onClick={() => {
                    onOpenDrawer({ type: "contact", id: ct.id });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-zinc-100"
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="h-3.5 w-3.5 text-zinc-900" />
                    <span className="font-semibold text-zinc-950">{contactFullName(ct)}</span>
                  </span>
                  <span className="text-[11px] text-zinc-400">{ct.email}</span>
                </button>
              ))}
            </div>
          )}

          {results.deals.length > 0 && (
            <div className="mb-2">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Deals
              </div>
              {results.deals.map((d) => (
                <button
                  key={`d-${d.id}`}
                  onClick={() => {
                    onNavigate("deals");
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-zinc-100"
                >
                  <span className="flex items-center gap-2.5">
                    <Briefcase className="h-3.5 w-3.5 text-amber-600" />
                    <span className="font-semibold text-zinc-950">{d.title}</span>
                  </span>
                  <span className="font-semibold text-zinc-900 tabular-nums">
                    {formatMoney(d.value, d.currency)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {filteredNav.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Navigation
              </div>
              {filteredNav.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    onNavigate(id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-medium text-zinc-800 hover:bg-slate-100"
                >
                  <Icon className="h-3.5 w-3.5 text-zinc-400" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}

          {!searching && !hasRecords && filteredNav.length === 0 && (
            <div className="px-3 py-8 text-center text-zinc-400">No matches found for &ldquo;{query}&rdquo;.</div>
          )}
        </div>
      </div>
    </div>
  );
}
