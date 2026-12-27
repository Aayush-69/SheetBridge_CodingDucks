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
  MessageSquareText,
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
  { id: "contacts", title: "Contacts", desc: "Leads, emails, phones & linked accounts", icon: Users },
  { id: "companies", title: "Companies", desc: "Domains, industries, sizes & locations", icon: Building2 },
  { id: "deals", title: "Deals", desc: "Amounts, currencies, stages & close dates", icon: Briefcase },
];

const SAMPLE_NOTES: Record<EntityType, string> = {
  contacts: `Met Neha Kulkarni, VP Product at Prism Labs, neha@prismlabs.io, phone +91 9820112233, very interested (qualified)

New lead: Marcus Lee from HarborTech, marcus@harbortech.co, 415-555-0192, Director of Ops, contacted

Elena Rostova | elena@kestrel.ai | Head of Data at Kestrel Analytics | +44 20 7946 0958 | hot`,
  companies: `Prism Labs — https://www.prismlabs.io — contact@prismlabs.io — +91 9820112233

HarborTech Inc — harbortech.co — sales@harbortech.co`,
  deals: `Deal with Prism Labs for Annual CRM Sync ₹4,50,000, email neha@prismlabs.io, stage proposal

HarborTech pilot for Ops Automation $14,500, marcus@harbortech.co, qualified`,
};

export function UploadStep({ entityType, onChangeEntity, onReady, onLoadSample, onError, busy }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<"file" | "text">("file");
  const [dragging, setDragging] = useState(false);
  const [workbook, setWorkbook] = useState<LoadedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [headerRow, setHeaderRow] = useState<number | undefined>(undefined);
  const [previewData, setPreviewData] = useState<SheetParseResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [notesText, setNotesText] = useState("");

  const handleSelectEntity = (next: EntityType) => {
    if (next === entityType) return;
    onChangeEntity(next);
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

  const handleParseNotes = async () => {
    if (!notesText.trim()) return;
    setParsing(true);
    try {
      const parsed = await api.parseText(entityType, notesText.trim());
      if (!parsed.rows.length) {
        onError("Could not extract any records from that text.");
        return;
      }
      onReady({
        filename: parsed.filename,
        sheetName: parsed.sheet_name,
        headers: parsed.headers,
        rows: parsed.rows,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "Note parsing failed");
    } finally {
      setParsing(false);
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
    <div className="space-y-6 animate-view-in">
      {/* Entity Picker */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            1. Destination Object
          </label>
          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 shadow-2xs">
            <button
              onClick={() => setMode("file")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[11.5px] font-semibold transition-all ${
                mode === "file" ? "bg-zinc-950 text-white" : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel / CSV
            </button>
            <button
              onClick={() => setMode("text")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[11.5px] font-semibold transition-all ${
                mode === "text" ? "bg-zinc-950 text-white" : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Paste Messy Notes
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {ENTITY_CARDS.map(({ id, title, desc, icon: Icon }) => {
            const active = entityType === id;
            return (
              <button
                key={id}
                onClick={() => handleSelectEntity(id)}
                className={`surface-card flex items-start gap-3 rounded-xl p-4 text-left transition-all ${
                  active
                    ? "border-zinc-950 ring-1 ring-zinc-950"
                    : "hover:border-zinc-300"
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    active ? "bg-zinc-950 text-white" : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-zinc-950">{title}</div>
                  <div className="mt-0.5 text-xs text-zinc-500">{desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode A: Paste Messy Unstructured Text / WhatsApp / Email Signatures */}
      {mode === "text" ? (
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">AI Notes → Structured CRM Rows</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Paste WhatsApp leads, email signatures, or messy meeting notes. SheetBridge extracts names, emails, phones, companies, amounts &amp; stages automatically.
              </p>
            </div>
            <button
              onClick={() => setNotesText(SAMPLE_NOTES[entityType])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
            >
              <Sparkles className="h-3.5 w-3.5 text-rose-600" />
              Fill Sample Notes
            </button>
          </div>

          <textarea
            rows={7}
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder={SAMPLE_NOTES[entityType]}
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 font-mono text-xs leading-relaxed text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-950 focus:bg-white"
          />

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">
              Separate multiple leads with blank lines, semicolons, or new lines.
            </span>
            <button
              onClick={handleParseNotes}
              disabled={parsing || busy || !notesText.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5 text-rose-400" />
              {parsing ? "Extracting..." : "Extract & Map Rows"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        /* Mode B: File Upload Dropzone */
        <div>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              2. Upload Spreadsheet
            </label>
            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadSample}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download Sample .xlsx
              </button>
              <button
                onClick={() => onLoadSample(entityType)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-rose-400" />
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
            className={`surface-card flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-all ${
              dragging
                ? "border-zinc-950 bg-zinc-100"
                : "border-zinc-300 hover:border-zinc-500"
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-950 text-white shadow-sm">
              <UploadCloud className="h-5 w-5" />
            </div>
            <p className="font-display text-sm font-bold text-zinc-950">
              {parsing ? "Reading workbook..." : "Drop Excel or CSV here, or click to browse"}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Supports <span className="font-mono">.xlsx</span>, <span className="font-mono">.xls</span>,{" "}
              <span className="font-mono">.csv</span> · Multi-sheet picker · Header row detection · Currencies &amp; Excel dates
            </p>
          </div>
        </div>
      )}

      {/* Workbook Preview */}
      {mode === "file" && previewData && workbook && (
        <div className="surface-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-zinc-950">{previewData.filename}</div>
                <div className="font-mono text-[11px] text-zinc-500">
                  {previewData.rows.length} rows · {previewData.headers.length} columns
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {workbook.sheetNames.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-600">
                  Sheet:
                  <select
                    value={selectedSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-900 outline-none focus:border-zinc-950"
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
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-600">
                  Header Row:
                  <select
                    value={headerRow ?? previewData.headerRowIndex}
                    onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-900 outline-none focus:border-zinc-950"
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
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
              >
                Continue to Mapping
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {previewData.rows.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">
                    {previewData.headers.slice(0, 8).map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {previewData.rows.slice(0, 4).map((r, i) => (
                    <tr key={i}>
                      {previewData.headers.slice(0, 8).map((h) => (
                        <td key={h} className="max-w-[180px] truncate px-3 py-2 text-zinc-700">
                          {String(r[h] ?? "") || <span className="text-zinc-300">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-xs text-amber-700">This sheet is empty.</p>
          )}
        </div>
      )}
    </div>
  );
}
