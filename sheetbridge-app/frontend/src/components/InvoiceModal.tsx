import { useEffect, useState } from "react";
import { Code2, Copy, FileText, Printer, X, Check } from "lucide-react";
import type { CrmRecord } from "../types";
import { buildWebhookPayload } from "../lib/engine";
import { formatINR, formatTimestamp } from "../lib/format";

interface Props {
  record: CrmRecord | null;
  initialMode?: "invoice" | "json";
  onClose: () => void;
}

export function InvoiceModal({ record, initialMode = "invoice", onClose }: Props) {
  const [mode, setMode] = useState<"invoice" | "json">(initialMode);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, record]);

  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [record, onClose]);

  if (!record) return null;

  const payloadJson = JSON.stringify(buildWebhookPayload(record), null, 2);
  const expected18 = Math.round(record.deal_value_inr * 1.18 * 100) / 100;
  const gstMatched = record.deal_value_inr <= 0 || Math.abs(record.invoice_amount_inr - expected18) <= 2;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payloadJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard error
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#26262C] bg-[#141418] shadow-2xl">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#26262C] bg-[#0B0B0D] px-5 py-3">
          <div className="inline-flex rounded-lg border border-[#26262C] bg-[#141418] p-0.5">
            <button
              onClick={() => setMode("invoice")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "invoice" ? "bg-[#DC2626] text-white" : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Invoice Preview
            </button>
            <button
              onClick={() => setMode("json")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "json" ? "bg-[#DC2626] text-white" : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Webhook / JSON
            </button>
          </div>

          <div className="flex items-center gap-2">
            {mode === "invoice" ? (
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#26262C] bg-[#141418] px-3 py-1.5 text-xs font-semibold text-[#F5F5F5] hover:border-[#DC2626]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
            ) : (
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#26262C] bg-[#141418] px-3 py-1.5 text-xs font-semibold text-[#F5F5F5] hover:border-[#DC2626]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#DC2626]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy Payload"}
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#26262C] hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {mode === "invoice" ? (
          <div id="printable-invoice" className="overflow-y-auto bg-[#F5F5F5] p-8 text-[#0B0B0D]">
            <div className="mb-6 h-1.5 w-full bg-[#DC2626]" />

            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-300 pb-6">
              <div>
                <div className="text-xl font-extrabold tracking-tight text-[#0B0B0D]">Sheet Bridge</div>
                <div className="mt-0.5 text-xs font-medium text-zinc-600">
                  HyperLearningTech Winter Hackathon 2026
                </div>
                <div className="mt-1 font-mono text-[11px] text-zinc-500">
                  Batch: {record.batch_id}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#DC2626]">
                  Tax Invoice (INR)
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-[#0B0B0D]">
                  {record.invoice_number}
                </div>
                <div className="mt-1 font-mono text-xs text-zinc-600">
                  Date: {record.invoice_date}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Billed To
                </div>
                <div className="mt-1 text-sm font-bold text-[#0B0B0D]">{record.full_name}</div>
                {record.company && <div className="text-sm text-zinc-700">{record.company}</div>}
                <div className="mt-0.5 font-mono text-xs text-zinc-600">{record.email}</div>
                {record.phone && <div className="font-mono text-xs text-zinc-600">{record.phone}</div>}
                {record.city && <div className="text-xs text-zinc-600">{record.city}</div>}
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  GSTIN
                </div>
                <div className="mt-1 rounded border border-zinc-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#0B0B0D]">
                  {record.gstin || "N/A"}
                </div>
                <div className="mt-2 font-mono text-[10px] text-zinc-500">
                  Sync Count: {record.sync_count} · Idempotent Key
                </div>
              </div>
            </div>

            <table className="mt-7 w-full border-collapse text-sm">
              <thead>
                <tr className="border-y-2 border-[#0B0B0D] text-left text-[11px] font-bold uppercase tracking-wider text-[#0B0B0D]">
                  <th className="py-2.5">Description</th>
                  <th className="py-2.5 text-right">Taxable Value</th>
                  <th className="py-2.5 text-right">GST (18%)</th>
                  <th className="py-2.5 text-right">Total (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-zinc-300">
                  <td className="py-4 font-medium text-[#0B0B0D]">
                    {record.notes || "CRM Synced Billing Item"}
                  </td>
                  <td className="py-4 text-right font-mono text-zinc-700 tabular-nums">
                    {formatINR(record.deal_value_inr || record.invoice_amount_inr / 1.18)}
                  </td>
                  <td className="py-4 text-right font-mono text-zinc-700 tabular-nums">
                    {formatINR(record.gst_amount_inr)}
                  </td>
                  <td className="py-4 text-right font-mono font-bold text-[#0B0B0D] tabular-nums">
                    {formatINR(record.invoice_amount_inr)}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
              <div className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-[11px]">
                <span className="font-bold text-[#0B0B0D]">18% GST Check: </span>
                <span className={gstMatched ? "font-semibold text-[#0B0B0D]" : "font-bold text-[#DC2626]"}>
                  {gstMatched ? "Verified (Deal × 1.18 matches)" : `Mismatch (Expected ${formatINR(expected18)})`}
                </span>
              </div>

              <div className="w-64 space-y-1.5 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Base Amount</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(record.deal_value_inr || record.invoice_amount_inr / 1.18)}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>GST @ 18%</span>
                  <span className="font-mono tabular-nums">{formatINR(record.gst_amount_inr)}</span>
                </div>
                <div className="flex justify-between border-t-2 border-[#0B0B0D] pt-2 text-base font-extrabold text-[#0B0B0D]">
                  <span>Total Payable</span>
                  <span className="font-mono text-[#DC2626] tabular-nums">
                    {formatINR(record.invoice_amount_inr)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-zinc-300 pt-3 text-[11px] text-zinc-500">
              Synced idempotently on {formatTimestamp(record.last_synced_at)} · Keyed by normalized email{" "}
              <span className="font-mono">{record.email}</span>.
            </div>
          </div>
        ) : (
          <div className="overflow-y-auto bg-[#0B0B0D] p-5">
            <div className="mb-3 flex items-center justify-between text-[11px] text-[#A1A1AA]">
              <span className="font-mono">POST https://crm-webhook.endpoint/events/sheet-bridge</span>
              <span className="rounded border border-[#4C0519] bg-[#4C0519]/60 px-2 py-0.5 font-mono text-[10px] text-[#F5F5F5]">
                application/json
              </span>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-[#26262C] bg-[#141418] p-4 font-mono text-xs leading-relaxed text-[#F5F5F5]">
              {payloadJson}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
