import { useEffect, useState } from "react";
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Globe,
  History,
  LayoutTemplate,
  Sparkles,
  TrendingUp,
  Users,
  Webhook,
} from "lucide-react";
import type { DashboardData, DrawerTarget, NavTab } from "../../types";
import { api } from "../../lib/api";
import { entityLabel, formatCurrencyTotals, formatDateTime } from "../../lib/format";
import { Badge } from "../../components/Badge";

interface Props {
  onNavigate: (tab: NavTab) => void;
  onOpenDrawer: (target: DrawerTarget) => void;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
}

const STATUS_BAR_COLORS = [
  "bg-indigo-600",
  "bg-emerald-500",
  "bg-sky-500",
  "bg-amber-500",
  "bg-violet-500",
  "bg-slate-400",
  "bg-rose-500",
];

function batchBadge(status: DashboardData["recent_imports"][number]["status"]) {
  if (status === "completed") return <Badge tone="emerald">Completed</Badge>;
  if (status === "completed_with_errors") return <Badge tone="amber">With Errors</Badge>;
  if (status === "rolled_back") return <Badge tone="slate">Rolled Back</Badge>;
  return <Badge tone="rose">Failed</Badge>;
}

export function DashboardView({ onNavigate, onOpenDrawer, notify }: Props) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: Error) => notify(err.message, "error"))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  const { stats, lead_breakdown, top_companies, recent_imports, import_metrics } = data;
  const maxStatusCount = Math.max(1, ...lead_breakdown.map((l) => l.count));
  const totalContactsForPct = Math.max(1, stats.contacts);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Executive Welcome / Hero Strip */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-6 text-white shadow-sm">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-indigo-100">
              <Sparkles className="h-3 w-3 text-indigo-300" />
              Excel-to-CRM Command Center
            </div>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">
              Turn messy spreadsheets into clean CRM records.
            </h2>
            <p className="mt-1 max-w-xl text-sm text-slate-300">
              Auto-map columns, detect fuzzy duplicates &amp; typos, run bulk transforms, sync signed webhooks, and roll back any batch in one click.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate("import")}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-400"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Start New Import
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onNavigate("deals")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <Briefcase className="h-4 w-4" />
              Open Deals Board
            </button>
          </div>
        </div>
      </div>

      {/* 4 Hero KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          onClick={() => onNavigate("contacts")}
          className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Contacts</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {stats.contacts}
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-emerald-600">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Deduplicated by email
          </div>
        </button>

        <button
          onClick={() => onNavigate("companies")}
          className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Synced Companies</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {stats.companies}
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Globe className="h-3.5 w-3.5 text-emerald-600" />
            {import_metrics.domains_enriched} domain{import_metrics.domains_enriched === 1 ? "" : "s"} auto-enriched
          </div>
        </button>

        <button
          onClick={() => onNavigate("deals")}
          className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Active Deals</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {stats.deals}
          </div>
          <div className="mt-1.5 truncate text-[11px] font-medium text-slate-500 tabular-nums">
            {stats.pipeline_by_currency.length > 0
              ? formatCurrencyTotals(stats.pipeline_by_currency)
              : "Import a deals sheet to track"}
          </div>
        </button>

        <button
          onClick={() => onNavigate("history")}
          className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Import Success Rate</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {import_metrics.success_rate}%
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500 tabular-nums">
            {import_metrics.total_succeeded} / {import_metrics.total_processed} rows synced
          </div>
        </button>
      </div>

      {/* Analytics Row: Lead Status Chart + Top Companies */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Lead Status Distribution */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Lead Pipeline Distribution</h3>
              <p className="text-xs text-slate-500">Breakdown of contacts across CRM stages.</p>
            </div>
            <Badge tone="indigo">{stats.contacts} contacts</Badge>
          </div>

          {lead_breakdown.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-400">
              Import contacts to visualize your pipeline breakdown.
            </div>
          ) : (
            <div className="space-y-3">
              {lead_breakdown.map((item, idx) => {
                const widthPct = Math.max(4, Math.round((item.count / maxStatusCount) * 100));
                const sharePct = Math.round((item.count / totalContactsForPct) * 100);
                const barCls = STATUS_BAR_COLORS[idx % STATUS_BAR_COLORS.length];
                return (
                  <div key={item.status}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{item.status}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {item.count}{" "}
                        <span className="font-normal text-slate-400">({sharePct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barCls}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Top Companies Leaderboard (click to open 360° drawer) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Top Accounts</h3>
              <p className="text-xs text-slate-500">Click any company for 360° view.</p>
            </div>
            <button
              onClick={() => onNavigate("companies")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              View all →
            </button>
          </div>

          {top_companies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-400">
              No linked companies yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {top_companies.map((co) => (
                <button
                  key={co.id}
                  onClick={() => onOpenDrawer({ type: "company", id: co.id })}
                  className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:bg-slate-50/80 rounded-lg px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">{co.name}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {co.domain || co.industry || "Auto-linked account"}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums">
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      {co.contact_count} contact{co.contact_count === 1 ? "" : "s"}
                    </span>
                    {co.deal_count > 0 && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                        {co.deal_count} deal{co.deal_count === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Recent Imports + Automation Status */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              <h3 className="text-sm font-bold text-slate-900">Recent Imports</h3>
            </div>
            <button
              onClick={() => onNavigate("history")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Full history →
            </button>
          </div>
          {recent_imports.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-400">
              No import batches yet. Start by uploading an Excel or CSV file.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent_imports.map((b) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">
                      #{b.id} · {b.filename}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {entityLabel(b.entity_type)} · {formatDateTime(b.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-emerald-700 tabular-nums">
                      +{b.created_count}
                    </span>
                    <span className="text-[11px] font-medium text-indigo-700 tabular-nums">
                      ~{b.updated_count}
                    </span>
                    {b.failed_count > 0 && (
                      <span className="text-[11px] font-semibold text-rose-600 tabular-nums">
                        !{b.failed_count}
                      </span>
                    )}
                    {batchBadge(b.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3 lg:col-span-4">
          <button
            onClick={() => onNavigate("templates")}
            className="flex flex-1 items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-indigo-300"
          >
            <div>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <LayoutTemplate className="h-4 w-4" />
              </div>
              <div className="mt-3 text-sm font-bold text-slate-900">Mapping Templates</div>
              <div className="mt-0.5 text-xs text-slate-500">
                {import_metrics.templates_count} saved template{import_metrics.templates_count === 1 ? "" : "s"} ready
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            onClick={() => onNavigate("integrations")}
            className="flex flex-1 items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-indigo-300"
          >
            <div>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Webhook className="h-4 w-4" />
              </div>
              <div className="mt-3 text-sm font-bold text-slate-900">Webhooks &amp; Sync</div>
              <div className="mt-0.5 text-xs text-slate-500">
                {import_metrics.webhooks_count} outbound endpoint{import_metrics.webhooks_count === 1 ? "" : "s"}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </button>
        </section>
      </div>
    </div>
  );
}
