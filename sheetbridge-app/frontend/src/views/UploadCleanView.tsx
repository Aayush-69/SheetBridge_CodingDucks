import { useRef, useState } from "react";
import {
  ArrowRight,
  Database,
  UploadCloud,
  Sparkles,
  Check,
  AlertTriangle,
  OctagonX,
  Trash2,
} from "lucide-react";
import type { CanonicalField, HeaderMapping, ProcessedRow, RiskStatus } from "../types";
import { CRM_FIELDS } from "../lib/mapper";
import { formatINR } from "../lib/format";

interface Props {
  filename: string;
  sheetName: string;
  headers: string[];
  mappings: HeaderMapping[];
  processedRows: ProcessedRow[];
  onUploadFile: (file: File) => Promise<void>;
  onLoadDemo: () => void;
  onChangeMapping: (sourceHeader: string, targetField: CanonicalField | "") => void;
  onClearAliases: () => void;
  onProceedToGate: () => void;
  aliasCount: number;
}

type DiffFilter = "All" | RiskStatus | "Changed";

function RiskTag({ status }: { status: RiskStatus }) {
  if (status === "Safe") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#3F3F46] bg-[#1E1E24] px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-[#F5F5F5]">
        <Check className="h-3 w-3 text-[#F5F5F5]" />
        Safe
      </span>
    );
  }
  if (status === "Review") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#DC2626]/40 bg-[#4C0519]/40 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-[#F5F5F5]">
        <AlertTriangle className="h-3 w-3 text-[#DC2626]" />
        Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-[#DC2626] bg-[#DC2626] px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wide text-white">
      <OctagonX className="h-3 w-3" />
      Block
    </span>
  );
}

export function UploadCleanView({
  filename,
  sheetName,
  headers,
  mappings,
  processedRows,
  onUploadFile,
  onLoadDemo,
  onChangeMapping,
  onClearAliases,
  onProceedToGate,
  aliasCount,
}: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [filter, setFilter] = useState<DiffFilter>("All");
  const [showAll, setShowAll] = useState(false);

  const safeCount = processedRows.filter((r) => r.riskStatus === "Safe").length;
  const reviewCount = processedRows.filter((r) => r.riskStatus === "Review").length;
  const blockCount = processedRows.filter((r) => r.riskStatus === "Block").length;
  const dupCount = processedRows.filter((r) => r.issues.includes("DUPLICATE EMAIL")).length;
  const gstCount = processedRows.filter((r) => r.issues.includes("GST MISMATCH (18%)")).length;
  const changedCount = processedRows.filter((r) => r.diffs.some((d) => d.changed)).length;

  const filtered = processedRows.filter((r) => {
    if (filter === "All") return true;
    if (filter === "Changed") return r.diffs.some((d) => d.changed);
    return r.riskStatus === filter;
  });

  const displayed = showAll ? filtered : filtered.slice(0, 35);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    onUploadFile(file);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Intake Zone */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors lg:col-span-8 ${
            dragging
              ? "border-[#DC2626] bg-[#4C0519]/30"
              : "border-[#26262C] bg-[#141418] hover:border-[#DC2626]/70"
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#DC2626]/40 bg-[#4C0519]/60 text-[#F5F5F5]">
            <UploadCloud className="h-5 w-5" />
          </div>
          <p className="text-sm font-bold text-[#F5F5F5]">
            Drop your <span className="font-mono">.csv</span> or <span className="font-mono">.xlsx</span> file here, or click to browse
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            {filename
              ? `Active file: ${filename} (${sheetName || "Sheet1"}) · ${processedRows.length} rows loaded`
              : "Zero API keys required · Processed locally & persisted in localStorage"}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#26262C] bg-[#141418] p-5 lg:col-span-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded border border-[#4C0519] bg-[#4C0519]/50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#F5F5F5]">
              <Sparkles className="h-3 w-3 text-[#DC2626]" />
              One-Click Demo
            </div>
            <h2 className="mt-2.5 text-sm font-bold text-[#F5F5F5]">
              Instant 100-Row Messy Indian SMB Sheet
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
              Includes uppercase Gmail, extra spaces, mixed <span className="font-mono">+91</span> phones, <span className="font-mono">DD/MM/YYYY</span> dates, 2 duplicates, missing fields, negative amount &amp; 18% GST mismatches.
            </p>
          </div>
          <button
            onClick={onLoadDemo}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#B91C1C]"
          >
            <Database className="h-4 w-4" />
            Load Messy 100-Row Demo Dataset
          </button>
        </div>
      </section>

      {/* Mapping + Alias Memory Panel */}
      {headers.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[#26262C] bg-[#141418]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26262C] px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#F5F5F5]">
                Smart Header Mapping &amp; Alias Memory
              </h3>
              <p className="text-[11.5px] text-[#A1A1AA]">
                Manual overrides are saved in <span className="font-mono text-[#F5F5F5]">localStorage</span> and auto-matched on future uploads.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="rounded border border-[#26262C] bg-[#0B0B0D] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA]">
                Aliases remembered: <strong className="text-[#F5F5F5]">{aliasCount}</strong>
              </span>
              {aliasCount > 0 && (
                <button
                  onClick={onClearAliases}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#26262C] bg-[#0B0B0D] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA] hover:border-[#DC2626] hover:text-[#F5F5F5]"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear Memory
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-2.5 p-5 sm:grid-cols-2 lg:grid-cols-5">
            {mappings.map((m) => (
              <div
                key={m.sourceHeader}
                className={`rounded-xl border p-3 transition-colors ${
                  m.remembered
                    ? "border-[#DC2626]/60 bg-[#4C0519]/25"
                    : "border-[#26262C] bg-[#0B0B0D]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[11px] font-semibold text-[#F5F5F5]">
                    {m.sourceHeader}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                      m.remembered
                        ? "bg-[#DC2626] text-white"
                        : m.targetField
                        ? "bg-[#26262C] text-[#F5F5F5]"
                        : "bg-[#1A1A20] text-[#71717A]"
                    }`}
                  >
                    {m.remembered ? "MEM 100%" : m.targetField ? `${m.confidence}%` : "SKIP"}
                  </span>
                </div>
                <select
                  value={m.targetField}
                  onChange={(e) =>
                    onChangeMapping(m.sourceHeader, e.target.value as CanonicalField | "")
                  }
                  className="mt-2 w-full rounded-lg border border-[#26262C] bg-[#141418] px-2 py-1.5 text-[11.5px] font-medium text-[#F5F5F5] outline-none focus:border-[#DC2626]"
                >
                  <option value="">— Ignore Column —</option>
                  {CRM_FIELDS.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                      {f.required ? " *" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Risk KPI Strip + Diff Table */}
      {processedRows.length > 0 && (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Total Rows", value: processedRows.length, highlight: false },
              { label: "Safe", value: safeCount, highlight: false },
              { label: "Review", value: reviewCount, highlight: reviewCount > 0 },
              { label: "Block", value: blockCount, highlight: blockCount > 0 },
              { label: "Duplicates", value: dupCount, highlight: dupCount > 0 },
              { label: "GST Mismatch", value: gstCount, highlight: gstCount > 0 },
            ].map((k) => (
              <div
                key={k.label}
                className={`rounded-xl border px-4 py-3 ${
                  k.highlight
                    ? "border-[#DC2626]/50 bg-[#4C0519]/30"
                    : "border-[#26262C] bg-[#141418]"
                }`}
              >
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  {k.label}
                </div>
                <div
                  className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                    k.highlight ? "text-[#DC2626]" : "text-[#F5F5F5]"
                  }`}
                >
                  {k.value}
                </div>
              </div>
            ))}
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#26262C] bg-[#141418]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26262C] px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["All", "Safe", "Review", "Block", "Changed"] as DiffFilter[]).map((f) => {
                  const active = filter === f;
                  const count =
                    f === "All"
                      ? processedRows.length
                      : f === "Safe"
                      ? safeCount
                      : f === "Review"
                      ? reviewCount
                      : f === "Block"
                      ? blockCount
                      : changedCount;
                  return (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? "border-[#DC2626] bg-[#DC2626] text-white"
                          : "border-[#26262C] bg-[#0B0B0D] text-[#A1A1AA] hover:text-[#F5F5F5]"
                      }`}
                    >
                      {f} <span className="ml-1 font-mono opacity-80">{count}</span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={onProceedToGate}
                className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#B91C1C]"
              >
                Proceed to Approval Gate
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#26262C] bg-[#0B0B0D] text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                    <th className="w-12 px-3 py-2.5 text-center">#</th>
                    <th className="w-24 px-3 py-2.5">Status</th>
                    <th className="w-16 px-2 py-2.5 text-center">Risk</th>
                    <th className="px-3 py-2.5">Raw → Cleaned Diffs</th>
                    <th className="px-3 py-2.5 text-right">Deal / Bill (₹)</th>
                    <th className="px-3 py-2.5">Issues Detected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26262C]">
                  {displayed.map((row) => {
                    const changedDiffs = row.diffs.filter((d) => d.changed);
                    return (
                      <tr
                        key={row.id}
                        className={
                          row.riskStatus === "Block"
                            ? "bg-[#4C0519]/20"
                            : "hover:bg-[#1A1A20]"
                        }
                      >
                        <td className="px-3 py-3 text-center font-mono text-[11px] text-[#71717A]">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-3">
                          <RiskTag status={row.riskStatus} />
                        </td>
                        <td className="px-2 py-3 text-center">
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${
                              row.riskScore >= 60
                                ? "text-[#DC2626]"
                                : row.riskScore >= 20
                                ? "text-[#F5F5F5]"
                                : "text-[#71717A]"
                            }`}
                          >
                            {row.riskScore}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          {changedDiffs.length > 0 ? (
                            <div className="space-y-1">
                              {changedDiffs.slice(0, 3).map((d) => (
                                <div key={d.field} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className="font-mono text-[10px] uppercase text-[#71717A]">
                                    {d.label}:
                                  </span>
                                  <span className="rounded bg-[#0B0B0D] px-1.5 py-0.5 font-mono text-[#A1A1AA] line-through">
                                    {d.raw || "(empty)"}
                                  </span>
                                  <span className="text-[#DC2626]">→</span>
                                  <span className="rounded border border-[#26262C] bg-[#0B0B0D] px-1.5 py-0.5 font-mono font-medium text-[#F5F5F5]">
                                    {d.cleaned || "(empty)"}
                                  </span>
                                </div>
                              ))}
                              {changedDiffs.length > 3 && (
                                <div className="font-mono text-[10px] text-[#71717A]">
                                  +{changedDiffs.length - 3} more normalized field(s)
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#A1A1AA]">
                              <span className="font-semibold text-[#F5F5F5]">{row.cleaned.full_name || "—"}</span>
                              <span className="mx-1.5 text-[#3F3F46]">·</span>
                              <span className="font-mono">{row.cleaned.email || "—"}</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          <div className="text-[11px] text-[#A1A1AA]">
                            {row.cleaned.deal_value_inr ? formatINR(row.cleaned.deal_value_inr) : "—"}
                          </div>
                          <div
                            className={`text-xs font-bold ${
                              row.issues.includes("GST MISMATCH (18%)") || row.issues.includes("NEGATIVE AMOUNT")
                                ? "text-[#DC2626]"
                                : "text-[#F5F5F5]"
                            }`}
                          >
                            {row.cleaned.invoice_amount_inr ? formatINR(row.cleaned.invoice_amount_inr) : "—"}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {row.issues.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {row.issues.map((code) => (
                                <span
                                  key={code}
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                                    code === "DUPLICATE EMAIL" ||
                                    code === "MISSING FIELD" ||
                                    code === "NEGATIVE AMOUNT" ||
                                    code === "INVALID EMAIL"
                                      ? "border-[#DC2626]/60 bg-[#4C0519]/60 text-[#F5F5F5]"
                                      : "border-[#26262C] bg-[#0B0B0D] text-[#A1A1AA]"
                                  }`}
                                >
                                  {code}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="font-mono text-[10.5px] text-[#71717A]">Clean</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filtered.length > 35 && (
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
        </>
      )}
    </div>
  );
}
