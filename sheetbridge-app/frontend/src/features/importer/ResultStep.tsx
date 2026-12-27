import { CheckCircle2, Download, RotateCcw, ArrowRight, Plus } from "lucide-react";
import type { ImportBatch, NavTab } from "../../types";
import { api } from "../../lib/api";
import { entityLabel } from "../../lib/format";

interface Props {
  batch: ImportBatch;
  onGoToTab: (tab: NavTab) => void;
  onStartNew: () => void;
  onRollback: (batchId: number) => Promise<void>;
  busy: boolean;
}

export function ResultStep({ batch, onGoToTab, onStartNew, onRollback, busy }: Props) {
  const rolledBack = batch.status === "rolled_back";
  return (
    <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border border-zinc-200/80 bg-white p-8 text-center shadow-xs">
      <div
        className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
          rolledBack ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
        }`}
      >
        {rolledBack ? <RotateCcw className="h-7 w-7" /> : <CheckCircle2 className="h-7 w-7" />}
      </div>

      <div>
        <h2 className="text-xl font-bold text-zinc-950">
          {rolledBack ? "Import Rolled Back" : "Import Complete"}
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          {batch.filename} → <strong>{entityLabel(batch.entity_type)}</strong> (Batch #{batch.id})
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Created</div>
          <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">{batch.created_count}</div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-900">Updated</div>
          <div className="mt-1 text-2xl font-bold text-indigo-800 tabular-nums">{batch.updated_count}</div>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Skipped</div>
          <div className="mt-1 text-2xl font-bold text-amber-800 tabular-nums">{batch.skipped_count}</div>
        </div>
        <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">Errors</div>
          <div className="mt-1 text-2xl font-bold text-rose-800 tabular-nums">{batch.failed_count}</div>
        </div>
      </div>

      {batch.webhook_deliveries && batch.webhook_deliveries.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left">
          <div className="text-xs font-semibold text-zinc-950 mb-1.5">
            Outbound Webhook Sync ({batch.webhook_deliveries.length})
          </div>
          <div className="space-y-1 text-xs">
            {batch.webhook_deliveries.map((d) => (
              <div key={d.id} className="flex items-center justify-between text-zinc-600">
                <span className="font-medium">{d.webhook_name}</span>
                <span className={`font-mono text-[11px] font-semibold ${d.success ? "text-emerald-700" : "text-rose-700"}`}>
                  {d.success ? `${d.status_code} OK` : `${d.status_code ?? "ERR"}`} · {d.latency_ms ?? 0}ms
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {batch.failed_count > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-left">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-rose-800">
              <strong>{batch.failed_count} row(s)</strong> could not be imported due to validation errors. Download the CSV, fix them, and re-import.
            </div>
            <a
              href={api.errorCsvUrl(batch.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download Errors CSV
            </a>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
        <button
          onClick={() => onGoToTab(batch.entity_type)}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800"
        >
          View {entityLabel(batch.entity_type)}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onStartNew}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-4 py-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Import Another File
        </button>

        {!rolledBack && (
          <button
            onClick={() => onRollback(batch.id)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo This Import
          </button>
        )}
      </div>
    </div>
  );
}
