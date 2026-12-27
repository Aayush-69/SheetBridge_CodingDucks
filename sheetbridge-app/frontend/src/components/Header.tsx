import { UploadCloud, ShieldCheck, Database, RotateCcw } from "lucide-react";
import type { TabId } from "../types";

interface Props {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  totalRows: number;
  gateCount: number;
  crmCount: number;
  onResetAll: () => void;
}

const TABS: Array<{ id: TabId; label: string; icon: typeof UploadCloud; countKey: "totalRows" | "gateCount" | "crmCount" }> = [
  { id: "upload", label: "Upload & Clean", icon: UploadCloud, countKey: "totalRows" },
  { id: "gate", label: "Approval Gate", icon: ShieldCheck, countKey: "gateCount" },
  { id: "crm", label: "CRM & Invoices", icon: Database, countKey: "crmCount" },
];

export function Header({ activeTab, onSelectTab, totalRows, gateCount, crmCount, onResetAll }: Props) {
  const counts = { totalRows, gateCount, crmCount };

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#26262C] bg-[#0B0B0D]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-7">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DC2626]/50 bg-[#4C0519]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="4" width="8" height="16" rx="1.5" stroke="#F5F5F5" strokeWidth="2" />
              <line x1="3" y1="9.5" x2="11" y2="9.5" stroke="#F5F5F5" strokeWidth="1.5" />
              <line x1="3" y1="14.5" x2="11" y2="14.5" stroke="#F5F5F5" strokeWidth="1.5" />
              <path d="M11 12H16.5" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="19" cy="12" r="2.7" fill="#DC2626" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-extrabold tracking-tight text-[#F5F5F5]">
                Sheet Bridge
              </span>
              <span className="rounded border border-[#4C0519] bg-[#4C0519]/60 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-[#F5F5F5]">
                MVP
              </span>
            </div>
            <div className="text-[10.5px] font-medium text-[#A1A1AA]">
              HyperLearningTech Winter Hackathon 2026
            </div>
          </div>
        </div>

        {/* Strict 3-Tab Navigation */}
        <nav className="flex items-center gap-1 rounded-xl border border-[#26262C] bg-[#141418] p-1">
          {TABS.map(({ id, label, icon: Icon, countKey }, idx) => {
            const active = activeTab === id;
            const count = counts[countKey];
            return (
              <button
                key={id}
                onClick={() => onSelectTab(id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#DC2626] text-white"
                    : "text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-[#F5F5F5]"
                }`}
              >
                <span className={`font-mono text-[10px] ${active ? "text-white/80" : "text-[#71717A]"}`}>
                  0{idx + 1}
                </span>
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
                {count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      active ? "bg-black/30 text-white" : "bg-[#26262C] text-[#F5F5F5]"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Clear State */}
        <button
          onClick={onResetAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#26262C] bg-[#141418] px-3 py-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#DC2626]/60 hover:bg-[#4C0519]/40 hover:text-[#F5F5F5]"
          title="Clear saved localStorage workspace"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Reset</span>
        </button>
      </div>
    </header>
  );
}
