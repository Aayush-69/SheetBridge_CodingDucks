import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Clock,
  FileSpreadsheet,
  GitMerge,
  Globe,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import type { DashboardData, DrawerTarget, NavTab } from "../../types";
import { api } from "../../lib/api";
import { entityLabel, formatCurrencyTotals, formatDateTime } from "../../lib/format";
import { Avatar } from "../../components/Avatar";
import { Badge } from "../../components/Badge";

interface Props {
  onNavigate: (tab: NavTab) => void;
  onOpenDrawer: (target: DrawerTarget) => void;
  onStatsChange: () => Promise<void>;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
}

function HealthGauge({ score }: { score: number }) {
  const radius = 38;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (Math.max(0, Math.min(100, score)) / 100) * circ;
  const stroke = score >= 90 ? "#059669" : score >= 75 ? "#0A0A0B" : "#E11D48";

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
        <circle cx="48" cy="48" r={radius} fill="none" stroke="#F4F4F5" strokeWidth="8" />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl font-bold leading-none text-zinc-950 tabular-nums">
          {score}
        </span>
        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
          Health
        </span>
      </div>
    </div>
  );
}

function VelocitySparkline({ data }: { data: Array<{ batch: string; rows: number; failed: number }> }) {
  if (data.length === 0) {
    return (
      <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-zinc-200 text-xs text-zinc-400">
        No import velocity yet
      </div>
    );
  }
  const w = 320;
  const h = 88;
  const pad = 10;
  const maxVal = Math.max(4, ...data.map((d) => d.rows));
  const stepX = data.length > 1 ? (w - pad * 2) / (data.length - 1) : 0;

  const pts = data.map((d, i) => {
    const x = data.length > 1 ? pad + i * stepX : w / 2;
    const y = h - pad - ((d.rows / maxVal) * (h - pad * 2));
    return { x, y, ...d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath =
    pts.length > 1
      ? `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${h - pad} L${pts[0].x.toFixed(1)},${h - pad} Z`
      : "";

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full overflow-visible">
        <defs>
          <linearGradient id="velGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0A0A0B" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#0A0A0B" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {areaPath && <path d={areaPath} fill="url(#velGrad)" />}
        {pts.length > 1 && (
          <path d={linePath} fill="none" stroke="#0A0A0B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {pts.map((p) => (
          <g key={p.batch}>
            <circle cx={p.x} cy={p.y} r="4" fill="#FFFFFF" stroke="#0A0A0B" strokeWidth="2" />
            <title>{`${p.batch}: ${p.rows} rows synced`}</title>
          </g>
        ))}
      </svg>
      <div className="mt-1 flex items-center justify-between px-1 font-mono text-[10px] text-zinc-400">
        {data.map((d) => (
          <span key={d.batch}>{d.batch}</span>
        ))}
      </div>
    </div>
  );
}

function batchBadge(status: DashboardData["recent_imports"][number]["status"]) {
  if (status === "completed") return <Badge tone="emerald">Clean</Badge>;
  if (status === "completed_with_errors") return <Badge tone="amber">Partial</Badge>;
  if (status === "rolled_back") return <Badge tone="slate">Reverted</Badge>;
  return <Badge tone="rose">Failed</Badge>;
}

export function DashboardView({ onNavigate, onOpenDrawer, onStatsChange, notify }: Props) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load dashboard", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSeedShowcase = async () => {
    setSeeding(true);
    try {
      await api.seedShowcase();
      await onStatsChange();
      await load();
      notify("Showcase workspace loaded: contacts, companies, multi-currency deals & live duplicates ready!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not seed showcase", "error");
    } finally {
      setSeeding(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-5">
        <div className="h-40 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
          ))}
        </div>
      </div>
    );
  }

  const { stats, top_companies, recent_imports, import_metrics, stage_funnel, roi, health_score, duplicate_count } = data;
  const maxFunnel = Math.max(1, ...stage_funnel.map((s) => s.count));
  const isEmpty = stats.contacts === 0 && stats.companies === 0 && stats.deals === 0;

  return (
    <div className="mx-auto max-w-[1200px] space-y-5 animate-view-in">
      {/* Precision Obsidian Command Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-zinc-900 bg-[#0A0A0B] p-6 text-white shadow-lg">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage: "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-rose-600/25 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-medium text-zinc-200">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
              Excel · WhatsApp · Email → Clean CRM
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-[26px]">
              Zero copy-paste. Zero bad data.
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
              Auto-map spreadsheets, parse chaotic sales notes into structured rows, merge fuzzy duplicates side-by-side, and push signed webhooks live.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isEmpty && (
              <button
                onClick={handleSeedShowcase}
                disabled={seeding}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-white/20 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-rose-400" />
                {seeding ? "Seeding..." : "Load Showcase Demo"}
              </button>
            )}
            <button
              onClick={() => onNavigate("import")}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-sm transition-all hover:bg-zinc-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Open Import Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Live Duplicate Action Banner (when duplicates exist!) */}
      {duplicate_count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-rose-900">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-600 text-white">
              <GitMerge className="h-3.5 w-3.5" />
            </div>
            <span>
              <strong>{duplicate_count} potential duplicate pair{duplicate_count === 1 ? "" : "s"}</strong> detected across your CRM. Merge them side-by-side without losing linked deals.
            </span>
          </div>
          <button
            onClick={() => onNavigate("duplicates")}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Review in Merge Studio
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Row 1: 4 Precision KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          onClick={() => onNavigate("contacts")}
          className="surface-card surface-card-hover rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Contacts</span>
            <Users className="h-4 w-4 text-zinc-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-zinc-950 tabular-nums">
              {stats.contacts}
            </span>
            <span className="text-[11px] font-medium text-emerald-600">
              {import_metrics.success_rate}% clean
            </span>
          </div>
          <div className="mt-1 text-[11.5px] text-zinc-400">
            {stats.companies} companies · {import_metrics.domains_enriched} enriched
          </div>
        </button>

        <button
          onClick={() => onNavigate("deals")}
          className="surface-card surface-card-hover rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Active Deals</span>
            <Briefcase className="h-4 w-4 text-zinc-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-zinc-950 tabular-nums">
              {stats.deals}
            </span>
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-zinc-500">
            {stats.pipeline_by_currency.length > 0
              ? formatCurrencyTotals(stats.pipeline_by_currency)
              : "No deals imported"}
          </div>
        </button>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Time Saved</span>
            <Clock className="h-4 w-4 text-zinc-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-bold text-zinc-950 tabular-nums">
              {roi.hours_saved}
            </span>
            <span className="text-xs font-semibold text-zinc-400">hrs</span>
          </div>
          <div className="mt-1 text-[11.5px] text-zinc-400 tabular-nums">
            {import_metrics.total_succeeded} rows automated vs manual
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Errors Blocked</span>
            <ShieldCheck className="h-4 w-4 text-zinc-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-bold text-zinc-950 tabular-nums">
              {roi.errors_prevented}
            </span>
            <span className="text-[11px] font-medium text-rose-600">prevented</span>
          </div>
          <div className="mt-1 text-[11.5px] text-zinc-400">
            Bad emails, typos &amp; exact dupes
          </div>
        </div>
      </div>

      {/* Row 2: Data Health Gauge + Velocity Sparkline + Deal Funnel */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Radial Health Gauge */}
        <section className="surface-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">CRM Data Health</h3>
              <p className="text-[11.5px] text-zinc-500">Live integrity score</p>
            </div>
            <Badge tone={health_score >= 85 ? "emerald" : "amber"}>
              {health_score >= 90 ? "Excellent" : health_score >= 75 ? "Good" : "Needs cleanup"}
            </Badge>
          </div>
          <div className="my-4 flex items-center gap-5">
            <HealthGauge score={health_score} />
            <div className="space-y-2 text-xs flex-1">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Domains enriched</span>
                <span className="font-mono font-semibold text-zinc-900">{import_metrics.domains_enriched}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Pending duplicates</span>
                <span className={`font-mono font-semibold ${duplicate_count > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                  {duplicate_count}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Saved templates</span>
                <span className="font-mono font-semibold text-zinc-900">{import_metrics.templates_count}</span>
              </div>
            </div>
          </div>
          <button
            onClick={() => onNavigate(duplicate_count > 0 ? "duplicates" : "import")}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-900 hover:text-white"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {duplicate_count > 0 ? "Resolve Duplicates" : "Import Next Batch"}
          </button>
        </section>

        {/* Import Velocity Sparkline */}
        <section className="surface-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">Import Velocity</h3>
              <p className="text-[11.5px] text-zinc-500">Rows synced per recent batch</p>
            </div>
            <span className="font-mono text-xs font-semibold text-zinc-900">
              {stats.imports} batch{stats.imports === 1 ? "" : "es"}
            </span>
          </div>
          <VelocitySparkline data={roi.velocity} />
          <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500">
            <span>Total processed</span>
            <span className="font-mono font-semibold text-zinc-900 tabular-nums">
              {import_metrics.total_processed} rows
            </span>
          </div>
        </section>

        {/* Deal Stage Funnel */}
        <section className="surface-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">Deal Funnel</h3>
              <p className="text-[11.5px] text-zinc-500">Live Kanban distribution</p>
            </div>
            <button
              onClick={() => onNavigate("deals")}
              className="text-[11.5px] font-semibold text-zinc-900 hover:text-rose-600"
            >
              Board →
            </button>
          </div>
          <div className="space-y-2">
            {stage_funnel.slice(0, 6).map((sf) => {
              const pct = sf.count > 0 ? Math.max(8, Math.round((sf.count / maxFunnel) * 100)) : 0;
              return (
                <div key={sf.stage} className="flex items-center gap-2.5 text-xs">
                  <span className="w-20 shrink-0 text-[11px] font-medium text-zinc-500">{sf.stage}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        sf.stage === "Won" ? "bg-emerald-500" : "bg-zinc-900"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-6 text-right font-mono text-[11px] font-semibold text-zinc-900 tabular-nums">
                    {sf.count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Row 3: Top Accounts + Recent Batches */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="surface-card rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">Top Accounts</h3>
              <p className="text-[11.5px] text-zinc-500">Click to open 360° drawer</p>
            </div>
            <button
              onClick={() => onNavigate("companies")}
              className="text-[11.5px] font-semibold text-zinc-900 hover:text-rose-600"
            >
              All →
            </button>
          </div>

          {top_companies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-xs text-zinc-400">
              No linked companies yet.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {top_companies.map((co) => (
                <button
                  key={co.id}
                  onClick={() => onOpenDrawer({ type: "company", id: co.id })}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-zinc-50 -mx-2"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={co.name} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-zinc-900">{co.name}</div>
                      <div className="flex items-center gap-1 truncate text-[11px] text-zinc-400">
                        {co.domain ? (
                          <>
                            <Globe className="h-3 w-3 shrink-0 text-emerald-600" />
                            <span>{co.domain}</span>
                          </>
                        ) : (
                          <span>{co.industry || "Linked account"}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px]">
                    <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-700">
                      {co.contact_count}c
                    </span>
                    {co.deal_count > 0 && (
                      <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 font-semibold text-white">
                        {co.deal_count}d
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card overflow-hidden rounded-2xl lg:col-span-7">
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">Recent Import Activity</h3>
              <p className="text-[11.5px] text-zinc-500">Full audit history with one-click rollback</p>
            </div>
            <button
              onClick={() => onNavigate("history")}
              className="text-[11.5px] font-semibold text-zinc-900 hover:text-rose-600"
            >
              History →
            </button>
          </div>
          {recent_imports.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-zinc-400">
              No imports yet — click <strong>Load Showcase Demo</strong> above or run your first file.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {recent_imports.map((b) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-zinc-50/70">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-zinc-900">
                      <span className="font-mono text-zinc-400">#{b.id}</span> {b.filename}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">
                      {entityLabel(b.entity_type)} · {formatDateTime(b.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono text-[11px]">
                    <span className="font-semibold text-emerald-700">+{b.created_count}</span>
                    <span className="font-semibold text-zinc-700">~{b.updated_count}</span>
                    {b.failed_count > 0 && (
                      <span className="font-semibold text-rose-600">!{b.failed_count}</span>
                    )}
                    {batchBadge(b.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
