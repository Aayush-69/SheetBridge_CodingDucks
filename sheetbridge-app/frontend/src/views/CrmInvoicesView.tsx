import { useState } from "react";
import { Code2, Database, FileText, History, RotateCcw, Search } from "lucide-react";
import type { AuditAction, AuditLogEntry, CrmRecord, SyncBatch } from "../types";
import { formatINR, formatTimestamp } from "../lib/format";

interface Props {
  crmRecords: CrmRecord[];
  batches: SyncBatch[];
  auditLogs: AuditLogEntry[];
  onUndoLastBatch: () => void;
  onInspectInvoice: (rec: CrmRecord, mode: "invoice" | "json") => void;
  onGoToGate: () => void;
}

const AUDIT_FILTERS: Array<"ALL" | AuditAction> = [
  "ALL",
  "UPLOADED",
  "CLEANED",
  "DUPLICATE_BLOCKED",
  "APPROVED",
  "REJECTED",
  "SYNCED",
  "BATCH_UNDONE",
];

export function CrmInvoicesView({
  crmRecords,
  batches,
  auditLogs,
  onUndoLastBatch,
  onInspectInvoice,
  onGoToGate,
}: Props) {
  const [query, setQuery] = useState("");
  const [auditFilter, setAuditFilter] = useState<"ALL" | AuditAction>("ALL");

  const activeBatch = batches.find((b) => !b.undone) || null;
  const totalInr = crmRecords.reduce((sum, r) => sum + (r.invoice_amount_inr || 0), 0);

  const filteredRecords = crmRecords.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.full_name.toLowerCase().includes(q) ||
      r.email.toLowerCase().includes(q) ||
      r.company.toLowerCase().includes(q) ||
      r.invoice_number.toLowerCase().includes(q)
    );
  });

  const filteredLogs = auditLogs.filter((l) =>
    auditFilter === "ALL" ? true : l.action === auditFilter
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI & Undo Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#26262C] bg-[#141418] p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Synced CRM Records
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#F5F5F5] tabular-nums">
            {crmRecords.length}
          </div>
          <div className="mt-0.5 text-[11px] text-[#71717A]">Keyed by lowercase email</div>
        </div>

        <div className="rounded-2xl border border-[#26262C] bg-[#141418] p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Total Billed (INR)
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-[#F5F5F5] tabular-nums">
            {formatINR(totalInr)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#71717A]">Inclusive of verified 18% GST</div>
        </div>

        <div className="rounded-2xl border border-[#26262C] bg-[#141418] p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Active Latest Batch
          </div>
          <div className="mt-1 font-mono text-sm font-bold text-[#F5F5F5]">
            {activeBatch ? activeBatch.batch_id : "None"}
          </div>
          <div className="mt-1 text-[11px] text-[#71717A]">
            {activeBatch
              ? `${activeBatch.created_count} created · ${activeBatch.updated_count} updated`
              : "Sync approved rows in Tab 02"}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#DC2626]/40 bg-[#4C0519]/25 p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#F5F5F5]">
            Batch Rollback
          </div>
          <button
            onClick={onUndoLastBatch}
            disabled={!activeBatch}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo Last Batch
          </button>
        </div>
      </section>

      {/* Synced CRM & Invoices Table */}
      <section className="overflow-hidden rounded-2xl border border-[#26262C] bg-[#141418]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26262C] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#DC2626]" />
            <h2 className="text-sm font-bold text-[#F5F5F5]">
              Synced CRM Records &amp; INR Invoices ({crmRecords.length})
            </h2>
          </div>
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#71717A]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, invoice..."
              className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] py-1.5 pl-8 pr-3 text-xs text-[#F5F5F5] outline-none focus:border-[#DC2626]"
            />
          </div>
        </div>

        {crmRecords.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-[#F5F5F5]">No synced CRM records yet</p>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Approve valid rows in the Approval Gate and click <strong>Sync Approved Rows</strong>.
            </p>
            <button
              onClick={onGoToGate}
              className="mt-4 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91C1C]"
            >
              Open Approval Gate
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#26262C] bg-[#0B0B0D] text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  <th className="px-5 py-2.5">Invoice ID</th>
                  <th className="px-3 py-2.5">Client / Email</th>
                  <th className="px-3 py-2.5">Company</th>
                  <th className="px-3 py-2.5 text-right">Base (₹)</th>
                  <th className="px-3 py-2.5 text-right">GST 18%</th>
                  <th className="px-3 py-2.5 text-right">Total (₹)</th>
                  <th className="px-3 py-2.5">Batch</th>
                  <th className="px-5 py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26262C]">
                {filteredRecords.map((rec) => (
                  <tr key={rec.email} className="hover:bg-[#1A1A20]">
                    <td className="px-5 py-3">
                      <div className="font-mono font-bold text-[#F5F5F5]">{rec.invoice_number}</div>
                      <div className="font-mono text-[10px] text-[#71717A]">{rec.invoice_date}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-[#F5F5F5]">{rec.full_name}</div>
                      <div className="font-mono text-[11px] text-[#A1A1AA]">{rec.email}</div>
                    </td>
                    <td className="px-3 py-3 text-[#A1A1AA]">
                      <div>{rec.company || "—"}</div>
                      {rec.city && <div className="text-[10.5px] text-[#71717A]">{rec.city}</div>}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#A1A1AA] tabular-nums">
                      {formatINR(rec.deal_value_inr || rec.invoice_amount_inr / 1.18)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#A1A1AA] tabular-nums">
                      {formatINR(rec.gst_amount_inr)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-[#F5F5F5] tabular-nums">
                      {formatINR(rec.invoice_amount_inr)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-mono text-[10.5px] text-[#F5F5F5]">{rec.batch_id}</div>
                      <div className="font-mono text-[10px] text-[#71717A]">
                        syncs: {rec.sync_count}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => onInspectInvoice(rec, "invoice")}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#26262C] bg-[#0B0B0D] px-2.5 py-1.5 text-[11px] font-semibold text-[#F5F5F5] hover:border-[#DC2626]"
                        >
                          <FileText className="h-3 w-3 text-[#DC2626]" />
                          Invoice
                        </button>
                        <button
                          onClick={() => onInspectInvoice(rec, "json")}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#26262C] bg-[#0B0B0D] px-2.5 py-1.5 text-[11px] font-semibold text-[#A1A1AA] hover:border-[#F5F5F5] hover:text-[#F5F5F5]"
                        >
                          <Code2 className="h-3 w-3" />
                          JSON
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Timestamped Audit Log */}
      <section className="overflow-hidden rounded-2xl border border-[#26262C] bg-[#141418]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26262C] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#DC2626]" />
            <h3 className="text-sm font-bold text-[#F5F5F5]">
              Timestamped Audit Log ({filteredLogs.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {AUDIT_FILTERS.map((code) => (
              <button
                key={code}
                onClick={() => setAuditFilter(code)}
                className={`rounded border px-2 py-0.5 font-mono text-[9.5px] font-semibold transition-colors ${
                  auditFilter === code
                    ? "border-[#DC2626] bg-[#DC2626] text-white"
                    : "border-[#26262C] bg-[#0B0B0D] text-[#A1A1AA] hover:text-white"
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-96 divide-y divide-[#26262C] overflow-y-auto font-mono text-[11px]">
          {filteredLogs.length === 0 ? (
            <div className="px-5 py-10 text-center font-sans text-xs text-[#71717A]">
              No audit events recorded for this filter yet.
            </div>
          ) : (
            filteredLogs.map((entry) => {
              const isAlert =
                entry.action === "DUPLICATE_BLOCKED" ||
                entry.action === "REJECTED" ||
                entry.action === "BATCH_UNDONE";
              return (
                <div
                  key={entry.id}
                  className={`flex flex-wrap items-start gap-3 px-5 py-2.5 ${
                    isAlert ? "bg-[#4C0519]/20" : "hover:bg-[#1A1A20]"
                  }`}
                >
                  <span className="w-40 shrink-0 text-[#71717A]">
                    {formatTimestamp(entry.timestamp)}
                  </span>
                  <span
                    className={`w-36 shrink-0 rounded border px-1.5 py-0.5 text-center text-[9.5px] font-bold ${
                      isAlert
                        ? "border-[#DC2626]/60 bg-[#DC2626]/20 text-[#DC2626]"
                        : entry.action === "SYNCED" || entry.action === "APPROVED"
                        ? "border-[#F5F5F5]/30 bg-[#F5F5F5]/10 text-[#F5F5F5]"
                        : "border-[#26262C] bg-[#0B0B0D] text-[#A1A1AA]"
                    }`}
                  >
                    {entry.action}
                  </span>
                  <span className="min-w-[240px] flex-1 font-sans text-xs text-[#F5F5F5]">
                    {entry.message}
                  </span>
                  {entry.batch_id && (
                    <span className="rounded border border-[#26262C] bg-[#0B0B0D] px-1.5 py-0.5 text-[9.5px] text-[#A1A1AA]">
                      {entry.batch_id}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
