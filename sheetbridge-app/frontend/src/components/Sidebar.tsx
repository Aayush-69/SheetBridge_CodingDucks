import {
  FileSpreadsheet,
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  LayoutTemplate,
  History,
  Webhook,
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
  countKey?: keyof Pick<CrmStats, "contacts" | "companies" | "deals" | "imports">;
}> = [
  { id: "dashboard", label: "Dashboard", section: "workspace", icon: LayoutDashboard },
  { id: "import", label: "Import Wizard", section: "workspace", icon: FileSpreadsheet },
  { id: "contacts", label: "Contacts", section: "crm", icon: Users, countKey: "contacts" },
  { id: "companies", label: "Companies", section: "crm", icon: Building2, countKey: "companies" },
  { id: "deals", label: "Deals", section: "crm", icon: Briefcase, countKey: "deals" },
  { id: "templates", label: "Templates", section: "config", icon: LayoutTemplate },
  { id: "history", label: "Import History", section: "config", icon: History, countKey: "imports" },
  { id: "integrations", label: "Webhooks & Sync", section: "config", icon: Webhook },
];

export function Sidebar({ activeTab, onSelect, stats, onRequestReset }: Props) {
  const renderGroup = (section: "workspace" | "crm" | "config", heading: string) => (
    <div className="space-y-0.5">
      <div className="px-3 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {heading}
      </div>
      {ITEMS.filter((i) => i.section === section).map(({ id, label, icon: Icon, countKey }) => {
        const active = activeTab === id;
        const count = countKey ? stats[countKey] : undefined;
        return (
          <button
            key={id}
            onClick={() => onSelect(id)}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-indigo-50 text-indigo-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Icon className={`h-4 w-4 ${active ? "text-indigo-600" : "text-slate-400"}`} />
              <span>{label}</span>
            </span>
            {typeof count === "number" && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  active ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-500"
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
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold tracking-tight text-slate-900">SheetBridge</div>
          <div className="truncate text-[11px] text-slate-500">Excel to CRM Importer</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {renderGroup("workspace", "Workspace")}
        {renderGroup("crm", "Built-in CRM")}
        {renderGroup("config", "Automation")}
      </nav>

      <div className="border-t border-slate-100 p-3">
        <button
          onClick={onRequestReset}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear Workspace Data
        </button>
      </div>
    </aside>
  );
}
