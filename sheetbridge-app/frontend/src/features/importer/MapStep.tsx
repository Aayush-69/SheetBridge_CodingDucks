import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Save, Sparkles, AlertCircle, LayoutTemplate } from "lucide-react";
import type { EntityType, FieldDefinition, MappingTemplate, ParsedSheetData } from "../../types";
import { Badge } from "../../components/Badge";
import { entityLabel } from "../../lib/format";

interface Props {
  entityType: EntityType;
  sheet: ParsedSheetData;
  fields: FieldDefinition[];
  mapping: Record<string, string>;
  confidence: Record<string, number>;
  templates: MappingTemplate[];
  onChangeMapping: (next: Record<string, string>) => void;
  onApplyTemplate: (tpl: MappingTemplate) => void;
  onSaveTemplate: (name: string) => Promise<void>;
  onAutoMatch: () => Promise<void>;
  onBack: () => void;
  onNext: () => void;
  busy: boolean;
}

export function MapStep({
  entityType,
  sheet,
  fields,
  mapping,
  confidence,
  templates,
  onChangeMapping,
  onApplyTemplate,
  onSaveTemplate,
  onAutoMatch,
  onBack,
  onNext,
  busy,
}: Props) {
  const [tplName, setTplName] = useState("");
  const [showSave, setShowSave] = useState(false);

  const mappedValues = new Set(Object.values(mapping).filter(Boolean));
  const missingRequired = fields.filter((f) => f.required && !mappedValues.has(f.key));
  const matchedCount = Object.values(mapping).filter(Boolean).length;

  const handleSelectField = (srcHeader: string, targetKey: string) => {
    const next = { ...mapping };
    // Avoid mapping two different columns to the same field unless it's "notes"
    if (targetKey && targetKey !== "notes") {
      for (const [col, val] of Object.entries(next)) {
        if (col !== srcHeader && val === targetKey) {
          next[col] = "";
        }
      }
    }
    next[srcHeader] = targetKey;
    onChangeMapping(next);
  };

  const handleSave = async () => {
    if (!tplName.trim()) return;
    await onSaveTemplate(tplName.trim());
    setTplName("");
    setShowSave(false);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="indigo">
            {matchedCount} of {sheet.headers.length} columns mapped
          </Badge>
          <span className="text-xs text-zinc-500">
            Destination: <strong className="text-zinc-950">{entityLabel(entityType)}</strong>
          </span>
          {missingRequired.length > 0 ? (
            <Badge tone="rose">
              <AlertCircle className="h-3 w-3" />
              Missing required: {missingRequired.map((f) => f.label).join(", ")}
            </Badge>
          ) : (
            <Badge tone="emerald">
              <Check className="h-3 w-3" />
              Required fields mapped
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {templates.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-2.5 py-1.5">
              <LayoutTemplate className="h-3.5 w-3.5 text-zinc-400" />
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = templates.find((t) => String(t.id) === e.target.value);
                  if (found) onApplyTemplate(found);
                  e.target.value = "";
                }}
                className="bg-transparent text-xs font-medium text-zinc-800 outline-none"
              >
                <option value="" disabled>
                  Apply saved template...
                </option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={onAutoMatch}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-zinc-900" />
            Auto-match
          </button>

          <button
            onClick={() => setShowSave((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save Template
          </button>
        </div>
      </div>

      {/* Inline Save Template Bar */}
      {showSave && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3">
          <input
            type="text"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
            placeholder="Template name (e.g., HubSpot Export, Monthly Sales Sheet)"
            className="min-w-[260px] flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-zinc-900"
          />
          <button
            onClick={handleSave}
            disabled={!tplName.trim() || matchedCount === 0}
            className="rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            Save Mapping
          </button>
          <button
            onClick={() => setShowSave(false)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Mapping Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <th className="w-[24%] px-5 py-3">Spreadsheet Column</th>
              <th className="w-[32%] px-4 py-3">Sample Values</th>
              <th className="w-[14%] px-4 py-3">Match</th>
              <th className="w-[30%] px-5 py-3">CRM Field ({entityLabel(entityType)})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sheet.headers.map((header) => {
              const target = mapping[header] || "";
              const score = confidence[header] || 0;
              const samples = sheet.rows
                .slice(0, 3)
                .map((r) => String(r[header] ?? "").trim())
                .filter(Boolean);

              return (
                <tr key={header} className={target ? "bg-white" : "bg-zinc-50/40"}>
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-zinc-950">{header}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    {samples.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {samples.slice(0, 2).map((s, idx) => (
                          <span
                            key={idx}
                            className="max-w-[200px] truncate rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-zinc-600"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-zinc-400">(empty)</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    {target ? (
                      score >= 85 ? (
                        <Badge tone="emerald">{score}% match</Badge>
                      ) : score > 0 ? (
                        <Badge tone="indigo">{score}% match</Badge>
                      ) : (
                        <Badge tone="indigo">Manual</Badge>
                      )
                    ) : (
                      <Badge tone="slate">Ignored</Badge>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <select
                      value={target}
                      onChange={(e) => handleSelectField(header, e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 text-xs font-medium outline-none transition-colors ${
                        target
                          ? "border-zinc-400 bg-zinc-50 text-zinc-950 focus:border-zinc-950"
                          : "border-zinc-200/80 bg-white text-zinc-500 focus:border-slate-400"
                      }`}
                    >
                      <option value="">— Skip / Do not import —</option>
                      {fields.map((f) => {
                        const usedElsewhere =
                          f.key !== "notes" && target !== f.key && mappedValues.has(f.key);
                        return (
                          <option key={f.key} value={f.key}>
                            {f.label}
                            {f.required ? " *" : ""}
                            {usedElsewhere ? " (mapped)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <button
          onClick={onNext}
          disabled={missingRequired.length > 0 || busy}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-zinc-800 disabled:opacity-40"
        >
          Preview &amp; Clean Data
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
