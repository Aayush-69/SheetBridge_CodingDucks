import { useState } from "react";
import {
  Check,
  CheckCheck,
  Download,
  Edit3,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import type { ApprovalState, DuplicateResolution, ProcessedRow } from "../types";
import { canRowBeApproved } from "../lib/engine";
import { formatINR } from "../lib/format";
import { downloadBlockedRowsCSV } from "../lib/spreadsheet";

interface Props {
  rows: ProcessedRow[];
  onApproveRow: (rowId: string) => void;
  onApproveAllSafe: () => void;
  onRejectRow: (rowId: string) => void;
  onEditRow: (row: ProcessedRow) => void;
  onResolveDuplicate: (rowId: string, resolution: DuplicateResolution) => void;
  onSyncApproved: () => void;
  onGoToUpload: () => void;
}

type GateFilter = "All" | ApprovalState | "Block" | "Duplicates";

function StatePill({ state }: { state: ApprovalState }) {
  if (state === "Synced") {
    return (
      <span className="rounded bg-[#F5F5F5] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0B0B0D]">
        Synced
      </span>
    );
  }
  if (state === "Approved") {
    return (
      <span className="rounded border border-[#F5F5F5]/40 bg-[#26262C] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5F5F5]">
        Approved
      </span>
    );
  }
  if (state === "Rejected") {
    return (
      <span className="rounded border border-[#DC2626]/60 bg-[#4C0519]/60 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
        Rejected
      </span>
    );
  }
  return (
    <span className="rounded border border-[#26262C] bg-[#0B0B0D] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
      Pending
    </span>
  );
}

export function ApprovalGateView({
  rows,
  onApproveRow,
  onApproveAllSafe,
  onRejectRow,
  onEditRow,
  onResolveDuplicate,
  onSyncApproved,
  onGoToUpload,
}: Props) {
  const [filter, setFilter] = useState<GateFilter>("All");
  const [showAll, setShowAll] = useState(false);

  const pendingCount = rows.filter((r) => r.approvalState === "Pending").length;
  const approvedCount = rows.filter((r) => r.approvalState === "Approved").length;
  const syncedCount = rows.filter((r) => r.approvalState === "Synced").length;
  const rejectedCount = rows.filter((r) => r.approvalState === "Rejected").length;
  const blockedCount = rows.filter((r) => r.riskStatus === "Block").length;
  const dupCount = rows.filter((r) => r.issues.includes("DUPLICATE EMAIL")).length;
  const exportableCount = rows.filter(
    (r) => r.riskStatus === "Block" || r.approvalState === "Rejected" || r.riskStatus === "Review"
  ).length;

  const safeApprovableCount = rows.filter(
    (r) => r.approvalState === "Pending" && r.riskStatus === "Safe" && canRowBeApproved(r)
  ).length;

  const filtered = rows.filter((r) => {
    if (filter === "All") return true;
    if (filter === "Block") return r.riskStatus === "Block";
    if (filter === "Duplicates") return r.issues.includes("DUPLICATE EMAIL");
    return r.approvalState === filter;
  });

  const displayed = showAll ? filtered : filtered.slice(0, 40);

  if (rows.length === 0) {
    return (
      <div className="animate-fade-in rounded-2xl border border-[#26262C] bg-[#141418] px-6 py-16 text-center">
        <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-[#DC2626]" />
        <h2 className="text-base font-bold text-[#F5F5F5]">No rows queued for review</h2>
        <p className="mt-1 text-xs text-[#A1A1AA]">
          Upload a `.csv`/`.xlsx` sheet or load the 100-row Indian SMB demo dataset first.
        </p>
        <button
          onClick={onGoToUpload}
          className="mt-5 rounded-xl bg-[#DC2626] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B91C1C]"
        >
          Go to Upload &amp; Clean
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Hard Gate State Machine Bar */}
      <section className="rounded-2xl border border-[#26262C] bg-[#141418] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC2626]">
              Strict State Machine · Pending → Approved → Synced / Rejected
            </div>
            <h2 className="mt-1 text-sm font-bold text-[#F5F5F5]">
              No row can sync to CRM unless explicitly <span className="underline decoration-[#DC2626]">Approved</span> &amp; valid.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onApproveAllSafe}
              disabled={safeApprovableCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3F3F46] bg-[#0B0B0D] px-3.5 py-2 text-xs font-semibold text-[#F5F5F5] transition-colors hover:border-[#F5F5F5] disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Approve All Safe ({safeApprovableCount})
            </button>

            <button
              onClick={() => downloadBlockedRowsCSV(rows)}
              disabled={exportableCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626]/50 bg-[#4C0519]/40 px-3.5 py-2 text-xs font-semibold text-[#F5F5F5] transition-colors hover:bg-[#4C0519] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5 text-[#DC2626]" />
              Download Blocked CSV ({exportableCount})
            </button>

            <button
              onClick={onSyncApproved}
              disabled={approvedCount === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Sync Approved Rows ({approvedCount})
            </button>
          </div>
        </div>

        {/* Live State Counts */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: "Pending", count: pendingCount, active: false },
            { label: "Approved", count: approvedCount, active: approvedCount > 0 },
            { label: "Synced", count: syncedCount, active: false },
            { label: "Rejected", count: rejectedCount, active: rejectedCount > 0 },
          ].map((s) => (
            <div
              key={s.label}
              className={`rounded-xl border px-3.5 py-2.5 ${
                s.active ? "border-[#DC2626]/60 bg-[#4C0519]/30" : "border-[#26262C] bg-[#0B0B0D]"
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {s.label}
              </div>
              <div className="mt-0.5 font-mono text-xl font-bold text-[#F5F5F5] tabular-nums">
                {s.count}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Filters + Queue Table */}
      <section className="overflow-hidden rounded-2xl border border-[#26262C] bg-[#141418]">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#26262C] px-5 py-3">
          {(
            [
              ["All", rows.length],
              ["Pending", pendingCount],
              ["Approved", approvedCount],
              ["Synced", syncedCount],
              ["Rejected", rejectedCount],
              ["Block", blockedCount],
              ["Duplicates", dupCount],
            ] as Array<[GateFilter, number]>
          ).map(([key, cnt]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                filter === key
                  ? "border-[#DC2626] bg-[#DC2626] text-white"
                  : "border-[#26262C] bg-[#0B0B0D] text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              {key} <span className="ml-1 font-mono opacity-80">{cnt}</span>
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#26262C] bg-[#0B0B0D] text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                <th className="w-12 px-3 py-2.5 text-center">#</th>
                <th className="px-3 py-2.5">Contact &amp; Email</th>
                <th className="px-3 py-2.5">Company / Phone</th>
                <th className="px-3 py-2.5 text-right">Invoice (₹)</th>
                <th className="px-3 py-2.5">Risk &amp; Issues</th>
                <th className="px-3 py-2.5">State</th>
                <th className="w-60 px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26262C]">
              {displayed.map((row) => {
                const approvable = canRowBeApproved(row);
                const isDup = row.issues.includes("DUPLICATE EMAIL");
                const isSynced = row.approvalState === "Synced";
                return (
                  <tr
                    key={row.id}
                    className={
                      row.approvalState === "Rejected"
                        ? "bg-[#4C0519]/20 opacity-75"
                        : row.riskStatus === "Block"
                        ? "bg-[#4C0519]/15"
                        : "hover:bg-[#1A1A20]"
                    }
                  >
                    <td className="px-3 py-3 text-center font-mono text-[11px] text-[#71717A]">
                      {row.rowNumber}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-[#F5F5F5]">
                        {row.cleaned.full_name || <span className="text-[#DC2626]">(missing name)</span>}
                      </div>
                      <div className="font-mono text-[11px] text-[#A1A1AA]">
                        {row.cleaned.email || <span className="text-[#DC2626]">(missing email)</span>}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-[#F5F5F5]">{row.cleaned.company || "—"}</div>
                      <div className="font-mono text-[11px] text-[#71717A]">
                        {row.cleaned.phone || "—"}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      <div
                        className={`font-bold ${
                          row.cleaned.invoice_amount_inr <= 0 || row.issues.includes("GST MISMATCH (18%)")
                            ? "text-[#DC2626]"
                            : "text-[#F5F5F5]"
                        }`}
                      >
                        {formatINR(row.cleaned.invoice_amount_inr)}
                      </div>
                      {row.issues.includes("GST MISMATCH (18%)") && (
                        <div className="text-[10px] text-[#A1A1AA]">
                          18%: {formatINR(row.cleaned.expected_invoice_inr)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                            row.riskStatus === "Block"
                              ? "bg-[#DC2626] text-white"
                              : row.riskStatus === "Review"
                              ? "border border-[#DC2626]/40 bg-[#4C0519]/60 text-[#F5F5F5]"
                              : "bg-[#26262C] text-[#A1A1AA]"
                          }`}
                        >
                          {row.riskStatus} ({row.riskScore})
                        </span>
                        {row.issues.map((code) => (
                          <span
                            key={code}
                            className="rounded border border-[#26262C] bg-[#0B0B0D] px-1.5 py-0.5 font-mono text-[9px] text-[#A1A1AA]"
                          >
                            {code}
                          </span>
                        ))}
                      </div>

                      {/* Duplicate Resolution Controls */}
                      {isDup && !isSynced && (
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          <span className="mr-1 font-mono text-[10px] text-[#DC2626]">
                            Dup #{row.duplicateOfRow}:
                          </span>
                          {(
                            [
                              ["merge", "Merge"],
                              ["keep_new", "Keep New"],
                              ["skip", "Skip"],
                            ] as Array<[DuplicateResolution, string]>
                          ).map(([resKey, label]) => (
                            <button
                              key={resKey}
                              onClick={() => onResolveDuplicate(row.id, resKey)}
                              className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                                row.duplicateResolution === resKey
                                  ? "border-[#DC2626] bg-[#DC2626] text-white"
                                  : "border-[#26262C] bg-[#0B0B0D] text-[#A1A1AA] hover:text-white"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <StatePill state={row.approvalState} />
                      {row.invoiceNumber && (
                        <div className="mt-1 font-mono text-[10px] text-[#71717A]">
                          {row.invoiceNumber}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!isSynced && (
                          <>
                            <button
                              onClick={() => onEditRow(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#26262C] bg-[#0B0B0D] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F5F5] hover:border-[#F5F5F5]"
                              title="Edit row"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              onClick={() => onApproveRow(row.id)}
                              disabled={!approvable || row.approvalState === "Approved"}
                              title={
                                approvable
                                  ? "Approve row for CRM sync"
                                  : "Fix missing/invalid fields or resolve duplicate first"
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5F5] px-2.5 py-1.5 text-[11px] font-bold text-[#0B0B0D] hover:bg-white disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Check className="h-3 w-3" />
                              Approve
                            </button>
                            <button
                              onClick={() => onRejectRow(row.id)}
                              disabled={row.approvalState === "Rejected"}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DC2626]/50 bg-[#4C0519]/40 px-2 py-1.5 text-[11px] font-semibold text-[#DC2626] hover:bg-[#4C0519] disabled:opacity-30"
                              title="Reject row"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </>
                        )}
                        {isSynced && (
                          <span className="font-mono text-[10.5px] text-[#71717A]">
                            Locked ({row.syncedBatchId?.slice(-4)})
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filtered.length > 40 && (
          <div className="flex items-center justify-between border-t border-[#26262C] bg-[#0B0B0D] px-5 py-2.5 text-xs">
            <span className="font-mono text-[#A1A1AA]">
              Showing {displayed.length} of {filtered.length} rows
            </span>
            <button
              onClick={() => setShowAll((v) => !v)}
              className="font-semibold text-[#DC2626] hover:underline"
            >
              {showAll ? "Show fewer" : `Show all ${filtered.length} rows`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
