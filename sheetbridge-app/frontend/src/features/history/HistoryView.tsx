import { useEffect, useState } from "react";
import { Download, History, RotateCcw } from "lucide-react";
import type { ImportBatch } from "../../types";
import { api } from "../../lib/api";
import { entityLabel, formatDateTime } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";

interface Props {
  onStatsChange: () => Promise<void>;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
  onGoImport: () => void;
}

function batchBadge(status: ImportBatch["status"]) {
  if (status === "completed") return <Badge tone="emerald">Completed</Badge>;
  if (status === "completed_with_errors") return <Badge tone="amber">With Errors</Badge>;
  if (status === "rolled_back") return <Badge tone="slate">Rolled Back</Badge>;
  return <Badge tone="rose">Failed</Badge>;
}

export function HistoryView({ onStatsChange, notify, onGoImport }: Props) {
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listBatches();
      setBatches(res.batches);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load history", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRollback = async (batchId: number) => {
    setBusyId(batchId);
    try {
      const res = await api.rollbackBatch(batchId);
      notify(
        `Rolled back Batch #${batchId}: ${res.deleted} deleted, ${res.restored} restored.`,
        "info"
      );
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Rollback failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl rounded-xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-400">
        Loading import history...
      </div>
    );
  }

  if (batches.length === 0) {
    return (
      <div className="mx-auto max-w-6xl">
        <EmptyState
          icon={History}
          title="No imports yet"
          description="Every spreadsheet import is logged here with full counts, downloadable error CSVs, and one-click rollback."
          action={
            <button
              onClick={onGoImport}
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Start Your First Import
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <th className="px-5 py-3">Batch / File</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Created</th>
              <th className="px-4 py-3 text-right">Updated</th>
              <th className="px-4 py-3 text-right">Skipped</th>
              <th className="px-4 py-3 text-right">Errors</th>
              <th className="px-4 py-3">Imported At</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {batches.map((b) => (
              <tr key={b.id} className="hover:bg-zinc-50/70">
                <td className="px-5 py-3">
                  <div className="font-semibold text-zinc-950">
                    #{b.id} · {b.filename}
                  </div>
                  {b.sheet_name && (
                    <div className="text-[11px] text-zinc-400">Sheet: {b.sheet_name}</div>
                  )}
                </td>
                <td className="px-4 py-3 font-medium text-zinc-800">
                  {entityLabel(b.entity_type)}
                </td>
                <td className="px-4 py-3">{batchBadge(b.status)}</td>
                <td className="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                  {b.created_count}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-zinc-900 tabular-nums">
                  {b.updated_count}
                </td>
                <td className="px-4 py-3 text-right font-medium text-amber-700 tabular-nums">
                  {b.skipped_count}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-rose-700 tabular-nums">
                  {b.failed_count}
                </td>
                <td className="px-4 py-3 text-zinc-500 tabular-nums">
                  {formatDateTime(b.created_at)}
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center justify-end gap-2">
                    {b.failed_count > 0 && (
                      <a
                        href={api.errorCsvUrl(b.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Download className="h-3 w-3" />
                        Errors CSV
                      </a>
                    )}
                    {b.status !== "rolled_back" && (
                      <button
                        onClick={() => handleRollback(b.id)}
                        disabled={busyId === b.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-800 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {busyId === b.id ? "Undoing..." : "Rollback"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
