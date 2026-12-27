import {
  FileSpreadsheet,
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  LayoutTemplate,
  History,
  Webhook,
  GitMerge,
  Trash2,
} from "lucide-react";
import type { CrmStats, NavTab } from "../types";

interface Props {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  stats: CrmStats;
  onRequestReset: () => void;
}

const ITEMS: Array<{
  id: NavTab;
  label: string;
  section: "workspace" | "crm" | "config";
  icon: typeof FileSpreadsheet;
  countKey?: keyof Pick<CrmStats, "contacts" | "companies" | "deals" | "imports" | "duplicates">;
  alertBadge?: boolean;
}> = [
  { id: "dashboard", label: "Overview", section: "workspace", icon: LayoutDashboard },
  { id: "import", label: "Import Studio", section: "workspace", icon: FileSpreadsheet },
  { id: "duplicates", label: "Merge Studio", section: "workspace", icon: GitMerge, countKey: "duplicates", alertBadge: true },
  { id: "contacts", label: "Contacts", section: "crm", icon: Users, countKey: "contacts" },
  { id: "companies", label: "Companies", section: "crm", icon: Building2, countKey: "companies" },
  { id: "deals", label: "Deals", section: "crm", icon: Briefcase, countKey: "deals" },
  { id: "templates", label: "Templates", section: "config", icon: LayoutTemplate },
  { id: "history", label: "Import History", section: "config", icon: History, countKey: "imports" },
  { id: "integrations", label: "Webhooks", section: "config", icon: Webhook },
];

export function Sidebar({ activeTab, onSelect, stats, onRequestReset }: Props) {
  const renderGroup = (section: "workspace" | "crm" | "config", heading: string) => (
    <div className="space-y-0.5">
      <div className="px-2.5 pb-1 pt-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
        {heading}
      </div>
      {ITEMS.filter((i) => i.section === section).map(({ id, label, icon: Icon, countKey, alertBadge }) => {
        const active = activeTab === id;
        const count = countKey ? stats[countKey] : undefined;
        const showAlert = alertBadge && typeof count === "number" && count > 0;
        return (
          <button
            key={id}
            onClick={() => onSelect(id)}
            className={`group relative flex w-full items-center justify-between rounded-lg px-2.5 py-[7px] text-[13px] font-medium transition-all ${
              active
                ? "bg-zinc-900 text-white shadow-xs"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Icon
                className={`h-[15px] w-[15px] transition-colors ${
                  active ? "text-white" : "text-zinc-400 group-hover:text-zinc-700"
                }`}
                strokeWidth={active ? 2.1 : 1.8}
              />
              <span>{label}</span>
            </span>
            {typeof count === "number" && (count > 0 || !alertBadge) && (
              <span
                className={`min-w-[20px] rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums ${
                  showAlert
                    ? active
                      ? "bg-rose-500 text-white"
                      : "bg-rose-600 text-white"
                    : active
                    ? "bg-white/20 text-white"
                    : "bg-zinc-100 text-zinc-500"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <aside className="flex h-screen w-[240px] shrink-0 flex-col border-r border-zinc-200/80 bg-white">
      {/* Crisp Custom SVG Brand Mark */}
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-950 shadow-sm">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3" y="4" width="8" height="16" rx="2" stroke="#FFFFFF" strokeWidth="2" />
            <line x1="3" y1="9.5" x2="11" y2="9.5" stroke="#FFFFFF" strokeWidth="1.6" />
            <line x1="3" y1="14.5" x2="11" y2="14.5" stroke="#FFFFFF" strokeWidth="1.6" />
            <path d="M11 12H16.5" stroke="#F43F5E" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="19" cy="12" r="2.6" fill="#F43F5E" />
          </svg>
        </div>
        <div className="min-w-0">
          <div className="font-display text-[14.5px] font-bold tracking-tight text-zinc-950">
            SheetBridge
          </div>
          <div className="text-[10.5px] font-medium text-zinc-400">Precision CRM Sync</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {renderGroup("workspace", "Workspace")}
        {renderGroup("crm", "CRM Directory")}
        {renderGroup("config", "Automation")}
      </nav>

      {/* Footer status & reset */}
      <div className="border-t border-zinc-100 p-3 space-y-2">
        <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-2.5 py-2 border border-zinc-200/70">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-600">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Engine Ready
          </span>
          <span className="font-mono text-[10px] text-zinc-400">v2.5</span>
        </div>
        <button
          onClick={onRequestReset}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-zinc-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Reset Workspace
        </button>
      </div>
    </aside>
  );
}
