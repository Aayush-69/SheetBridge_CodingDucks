import { useRef, useState } from "react";
import {
  UploadCloud,
  Users,
  Building2,
  Briefcase,
  Sparkles,
  FileSpreadsheet,
  ArrowRight,
  Download,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { EntityType, ParsedSheetData } from "../../types";
import { api } from "../../lib/api";
import {
  exportRecordsToExcel,
  openSpreadsheetFile,
  parseSheetFromWorkbook,
  type LoadedWorkbook,
  type SheetParseResult,
} from "../../lib/spreadsheet";

interface Props {
  entityType: EntityType;
  onChangeEntity: (entity: EntityType) => void;
  onReady: (data: ParsedSheetData) => void;
  onLoadSample: (entity: EntityType) => Promise<void>;
  onError: (msg: string) => void;
  busy: boolean;
}

const ENTITY_CARDS: Array<{ id: EntityType; title: string; desc: string; icon: typeof Users }> = [
  { id: "contacts", title: "Contacts / Leads", desc: "Names, emails, phones, titles & linked companies", icon: Users },
  { id: "companies", title: "Companies", desc: "Accounts, domains, industries, sizes & locations", icon: Building2 },
  { id: "deals", title: "Deals / Pipeline", desc: "Opportunities, amounts, currencies, stages & close dates", icon: Briefcase },
];

export function UploadStep({ entityType, onChangeEntity, onReady, onLoadSample, onError, busy }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [workbook, setWorkbook] = useState<LoadedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [headerRow, setHeaderRow] = useState<number | undefined>(undefined);
  const [previewData, setPreviewData] = useState<SheetParseResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const handleSelectEntity = (next: EntityType) => {
    if (next === entityType) return;
    onChangeEntity(next);
    // Reset stale upload preview when changing destination entity
    if (previewData) {
      setWorkbook(null);
      setSelectedSheet("");
      setPreviewData(null);
    }
  };

  const handleDownloadSample = async () => {
    try {
      const ds = await api.getSample(entityType);
      await exportRecordsToExcel(ds.filename, ds.sheet_name || "Sheet1", ds.rows);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not generate sample .xlsx");
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["xlsx", "xls", "csv"].includes(ext)) {
      onError("Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.");
      return;
    }
    setParsing(true);
    try {
      const wb = await openSpreadsheetFile(file);
      if (wb.sheetNames.length === 0) {
        onError("No sheets found in this file.");
        return;
      }
      setWorkbook(wb);
      const first = wb.sheetNames[0];
      setSelectedSheet(first);
      setHeaderRow(undefined);
      const parsed = await parseSheetFromWorkbook(wb, first);
      setHeaderRow(parsed.headerRowIndex);
      setPreviewData(parsed);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not read spreadsheet file.");
    } finally {
      setParsing(false);
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!workbook) return;
    setSelectedSheet(sheetName);
    setParsing(true);
    try {
      const parsed = await parseSheetFromWorkbook(workbook, sheetName);
      setHeaderRow(parsed.headerRowIndex);
      setPreviewData(parsed);
    } finally {
      setParsing(false);
    }
  };

  const handleHeaderRowChange = async (idx: number) => {
    if (!workbook || !selectedSheet) return;
    setHeaderRow(idx);
    setParsing(true);
    try {
      const parsed = await parseSheetFromWorkbook(workbook, selectedSheet, idx);
      setPreviewData(parsed);
    } finally {
      setParsing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact Collapsible 60-Second Guided Demo Banner */}
      <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            <span>Quick 60-second walkthrough</span>
          </div>
          <button
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:text-indigo-900"
          >
            {showGuide ? "Hide steps" : "Show steps"}
            {showGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
        {showGuide && (
          <ol className="mt-2.5 grid gap-2 text-[11.5px] text-indigo-900/80 sm:grid-cols-4">
            <li className="rounded-lg bg-white/80 px-3 py-2 border border-indigo-100">
              <strong className="text-indigo-700">1. Load:</strong> Click &ldquo;Try Sample Messy File&rdquo; or drop your own `.xlsx`.
            </li>
            <li className="rounded-lg bg-white/80 px-3 py-2 border border-indigo-100">
              <strong className="text-indigo-700">2. Map:</strong> Review auto-matched columns &amp; save as a reusable template.
            </li>
            <li className="rounded-lg bg-white/80 px-3 py-2 border border-indigo-100">
              <strong className="text-indigo-700">3. Auto-Fix:</strong> Check the Quality Score, inspect diffs, and click Auto-Fix.
            </li>
            <li className="rounded-lg bg-white/80 px-3 py-2 border border-indigo-100">
              <strong className="text-indigo-700">4. Sync:</strong> Import to CRM, drag deals on Kanban, or roll back anytime.
            </li>
          </ol>
        )}
      </div>

      {/* Entity Picker */}
      <div>
        <label className="mb-2.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
          1. Where are you importing data?
        </label>
        <div className="grid gap-3 md:grid-cols-3">
          {ENTITY_CARDS.map(({ id, title, desc, icon: Icon }) => {
            const active = entityType === id;
            return (
              <button
                key={id}
                onClick={() => handleSelectEntity(id)}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                  active
                    ? "border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">{title}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dropzone */}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            2. Upload Excel or CSV file
          </label>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadSample}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download Sample .xlsx
            </button>
            <button
              onClick={() => onLoadSample(entityType)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try Sample Messy File
            </button>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <div
          onClick={() => inputRef.current?.click()}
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
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
            dragging
              ? "border-indigo-500 bg-indigo-50"
              : "border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/70"
          }`}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-900">
            {parsing ? "Reading spreadsheet..." : "Drop your Excel or CSV file here, or click to browse"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Supports <span className="font-medium">.xlsx</span>, <span className="font-medium">.xls</span>, and{" "}
            <span className="font-medium">.csv</span> · Handles multiple sheets, currencies, commas &amp; Excel dates
          </p>
        </div>
      </div>

      {/* Sheet Picker & Quick Preview */}
      {previewData && workbook && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">{previewData.filename}</div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {previewData.rows.length} row(s) · {previewData.headers.length} column(s) detected
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {workbook.sheetNames.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  Sheet:
                  <select
                    value={selectedSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500"
                  >
                    {workbook.sheetNames.map((sn) => (
                      <option key={sn} value={sn}>
                        {sn}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {previewData.previewMatrix.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  Header Row:
                  <select
                    value={headerRow ?? previewData.headerRowIndex}
                    onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500"
                  >
                    {previewData.previewMatrix.slice(0, 5).map((_, idx) => (
                      <option key={idx} value={idx}>
                        Row {idx + 1}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                onClick={() => onReady(previewData)}
                disabled={previewData.rows.length === 0 || busy}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                Continue to Column Mapping
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {previewData.rows.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Preview (first {Math.min(4, previewData.rows.length)} rows)
              </div>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    {previewData.headers.slice(0, 8).map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewData.rows.slice(0, 4).map((r, i) => (
                    <tr key={i}>
                      {previewData.headers.slice(0, 8).map((h) => (
                        <td key={h} className="max-w-[180px] truncate px-3 py-2 text-slate-700">
                          {String(r[h] ?? "") || <span className="text-slate-300">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {previewData.headers.length > 8 && (
                <p className="mt-2 text-[11px] text-slate-400">
                  + {previewData.headers.length - 8} more column(s) will be shown in mapping.
                </p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-amber-700">This sheet appears to be empty. Choose another sheet or file.</p>
          )}
        </div>
      )}
    </div>
  );
}
