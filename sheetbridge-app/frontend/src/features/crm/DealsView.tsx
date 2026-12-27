import { useEffect, useState } from "react";
import { Briefcase, Download, LayoutGrid, List, Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { CurrencyTotal, Deal } from "../../types";
import { api } from "../../lib/api";
import { exportRecordsToExcel } from "../../lib/spreadsheet";
import { formatMoney } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";
import { Modal } from "../../components/Modal";

interface Props {
  stages: string[];
  currencies: string[];
  onStatsChange: () => Promise<void>;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
  onGoImport: () => void;
}

const EMPTY_FORM: Partial<Deal> = {
  title: "",
  company_name: "",
  contact_email: "",
  value: 0,
  currency: "USD",
  stage: "New",
  close_date: "",
  owner: "",
  notes: "",
};

function stageTone(stage: string) {
  if (stage === "Won") return "emerald" as const;
  if (stage === "Lost") return "rose" as const;
  if (stage === "Negotiation" || stage === "Proposal") return "indigo" as const;
  if (stage === "Qualified") return "amber" as const;
  return "slate" as const;
}

export function DealsView({ stages, currencies, onStatsChange, notify, onGoImport }: Props) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [totals, setTotals] = useState<CurrencyTotal[]>([]);
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Deal> | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "kanban">("kanban");
  const [dragDealId, setDragDealId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);

  const load = async (q = query, st = stageFilter) => {
    setLoading(true);
    try {
      const res = await api.listDeals(q, st);
      setDeals(res.deals);
      setTotals(res.totals_by_currency);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load deals", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => load(query, stageFilter), 180);
    return () => window.clearTimeout(t);
  }, [query, stageFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.id) {
        await api.updateDeal(editing.id, editing);
        notify("Deal updated.", "success");
      } else {
        await api.createDeal(editing);
        notify("Deal created.", "success");
      }
      setEditing(null);
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (d: Deal) => {
    try {
      await api.deleteDeal(d.id);
      notify(`Deleted "${d.title}".`, "info");
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const handleMoveStage = async (dealId: number, targetStage: string) => {
    const deal = deals.find((d) => d.id === dealId);
    if (!deal || deal.stage === targetStage) return;
    setDeals((prev) => prev.map((d) => (d.id === dealId ? { ...d, stage: targetStage } : d)));
    try {
      await api.updateDeal(dealId, { stage: targetStage });
      notify(`Moved "${deal.title}" → ${targetStage}`, "success");
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to move deal", "error");
      await load();
    }
  };

  const handleExport = () => {
    exportRecordsToExcel(
      "SheetBridge_Deals.xlsx",
      "Deals",
      deals.map((d) => ({
        title: d.title,
        company_name: d.company_name,
        contact_email: d.contact_email,
        value: d.value,
        currency: d.currency,
        stage: d.stage,
        close_date: d.close_date,
        owner: d.owner,
        notes: d.notes,
      }))
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Multi-currency Pipeline Summary (never mixes currencies!) */}
      {totals.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {totals.map((t) => (
            <div
              key={t.currency}
              className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3 shadow-xs"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Pipeline ({t.currency}) · {t.deal_count} deal{t.deal_count === 1 ? "" : "s"}
              </div>
              <div className="mt-0.5 text-lg font-bold text-zinc-950 tabular-nums">
                {formatMoney(Number(t.total_value || 0), t.currency)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search deal, company, owner..."
              className="w-full rounded-lg border border-zinc-200/80 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-zinc-900"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-lg border border-zinc-200/80 bg-white px-3 py-2 text-xs font-medium text-zinc-800 outline-none focus:border-zinc-900"
          >
            <option value="">All Stages</option>
            {stages.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200/80 bg-white p-0.5">
            <button
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                viewMode === "kanban" ? "bg-zinc-100 text-zinc-900" : "text-zinc-500 hover:text-zinc-950"
              }`}
              title="Kanban Board"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Board
            </button>
            <button
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                viewMode === "table" ? "bg-zinc-100 text-zinc-900" : "text-zinc-500 hover:text-zinc-950"
              }`}
              title="Table View"
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
          <button
            onClick={handleExport}
            disabled={deals.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            onClick={() => setEditing({ ...EMPTY_FORM })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Deal
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-400">
          Loading deals...
        </div>
      ) : deals.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={query || stageFilter ? "No matching deals" : "No deals yet"}
          description="Upload a pipeline spreadsheet with multi-currency values and Excel dates — SheetBridge parses them cleanly."
          action={
            !query &&
            !stageFilter && (
              <button
                onClick={onGoImport}
                className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Import Deals
              </button>
            )
          }
        />
      ) : viewMode === "kanban" ? (
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max gap-3.5">
            {stages.map((st) => {
              const colDeals = deals.filter((d) => d.stage === st);
              const isOver = dragOverStage === st;
              return (
                <div
                  key={st}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStage(st);
                  }}
                  onDragLeave={() => setDragOverStage((prev) => (prev === st ? null : prev))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStage(null);
                    if (dragDealId !== null) {
                      handleMoveStage(dragDealId, st);
                      setDragDealId(null);
                    }
                  }}
                  className={`flex w-64 shrink-0 flex-col rounded-xl border p-3 transition-colors ${
                    isOver
                      ? "border-zinc-700 bg-zinc-50"
                      : "border-zinc-200/80 bg-slate-100/70"
                  }`}
                >
                  <div className="mb-2.5 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">{st}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-500 tabular-nums border border-zinc-200/80">
                        {colDeals.length}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2.5 min-h-[120px]">
                    {colDeals.map((d) => (
                      <div
                        key={d.id}
                        draggable
                        onDragStart={() => setDragDealId(d.id)}
                        onDragEnd={() => {
                          setDragDealId(null);
                          setDragOverStage(null);
                        }}
                        className="cursor-grab rounded-xl border border-zinc-200/80 bg-white p-3.5 shadow-xs transition-all hover:border-zinc-400 hover:shadow-sm active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-semibold text-zinc-950 leading-snug">{d.title}</div>
                          <button
                            onClick={() => setEditing({ ...d })}
                            className="rounded p-1 text-zinc-400 hover:bg-slate-100 hover:text-zinc-800"
                            title="Edit deal"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                        {d.company_name && (
                          <div className="mt-1 text-[11px] text-zinc-500">{d.company_name}</div>
                        )}
                        <div className="mt-2.5 flex items-center justify-between border-t border-zinc-100 pt-2">
                          <span className="font-mono text-xs font-bold text-zinc-950 tabular-nums">
                            {formatMoney(d.value, d.currency)}
                          </span>
                          {d.close_date && (
                            <span className="text-[10px] text-zinc-400 tabular-nums">{d.close_date}</span>
                          )}
                        </div>
                      </div>
                    ))}
                    {colDeals.length === 0 && (
                      <div className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-[11px] text-zinc-400">
                        Drop deal here
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3">Deal</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Value</th>
                  <th className="px-4 py-3">Close Date</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="w-24 px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deals.map((d) => (
                  <tr key={d.id} className="hover:bg-zinc-50/70">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-zinc-950">{d.title}</div>
                      {d.contact_email && (
                        <div className="text-[11px] text-zinc-500">{d.contact_email}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-zinc-800">{d.company_name || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={stageTone(d.stage)}>{d.stage}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-zinc-950 tabular-nums">
                      {formatMoney(d.value, d.currency)}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 tabular-nums">{d.close_date || "—"}</td>
                    <td className="px-4 py-3 text-zinc-600">{d.owner || "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setEditing({ ...d })}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-slate-100 hover:text-zinc-800"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(d)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title={editing?.id ? "Edit Deal" : "Add Deal"}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2">
                <span className="mb-1 block font-medium text-zinc-600">Deal Name *</span>
                <input
                  required
                  value={editing.title || ""}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Company</span>
                <input
                  value={editing.company_name || ""}
                  onChange={(e) => setEditing({ ...editing, company_name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Contact Email</span>
                <input
                  type="email"
                  value={editing.contact_email || ""}
                  onChange={(e) => setEditing({ ...editing, contact_email: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Value *</span>
                <input
                  required
                  type="number"
                  min={0}
                  step="0.01"
                  value={editing.value ?? 0}
                  onChange={(e) => setEditing({ ...editing, value: Number(e.target.value) })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Currency</span>
                <select
                  value={editing.currency || "USD"}
                  onChange={(e) => setEditing({ ...editing, currency: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Stage</span>
                <select
                  value={editing.stage || "New"}
                  onChange={(e) => setEditing({ ...editing, stage: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                >
                  {editing.stage && !stages.includes(editing.stage) && (
                    <option value={editing.stage}>{editing.stage}</option>
                  )}
                  {stages.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Close Date</span>
                <input
                  type="date"
                  value={editing.close_date || ""}
                  onChange={(e) => setEditing({ ...editing, close_date: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label className="col-span-2">
                <span className="mb-1 block font-medium text-zinc-600">Owner</span>
                <input
                  value={editing.owner || ""}
                  onChange={(e) => setEditing({ ...editing, owner: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label className="col-span-2">
                <span className="mb-1 block font-medium text-zinc-600">Notes</span>
                <textarea
                  rows={2}
                  value={editing.notes || ""}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-zinc-200/80 px-4 py-2 font-medium text-zinc-600 hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-zinc-950 px-4 py-2 font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Deal"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
