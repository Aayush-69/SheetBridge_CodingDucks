import { useEffect, useState } from "react";
import { Check, CheckCircle2, GitMerge, Sparkles } from "lucide-react";
import type { DuplicatePair, DuplicatesResponse } from "../../types";
import { api } from "../../lib/api";
import { Avatar } from "../../components/Avatar";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";

interface Props {
  onStatsChange: () => Promise<void>;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
  onGoImport: () => void;
}

const CONTACT_FIELDS = [
  ["first_name", "First Name"],
  ["last_name", "Last Name"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["job_title", "Job Title"],
  ["company_name", "Company"],
  ["lead_status", "Status"],
  ["city", "City"],
  ["notes", "Notes"],
] as const;

const COMPANY_FIELDS = [
  ["name", "Company Name"],
  ["domain", "Domain"],
  ["industry", "Industry"],
  ["size", "Size"],
  ["city", "City"],
  ["country", "Country"],
  ["owner", "Owner"],
  ["notes", "Notes"],
] as const;

function PairMergeCard({
  pair,
  onMerge,
  merging,
}: {
  pair: DuplicatePair;
  onMerge: (pair: DuplicatePair, values: Record<string, unknown>, primaryId: number, secondaryId: number) => Promise<void>;
  merging: boolean;
}) {
  const fields = pair.entity_type === "contacts" ? CONTACT_FIELDS : COMPANY_FIELDS;
  const [choices, setChoices] = useState<Record<string, "a" | "b">>(() => {
    const init: Record<string, "a" | "b"> = {};
    for (const [k] of fields) {
      const av = String(pair.record_a[k] ?? "").trim();
      const bv = String(pair.record_b[k] ?? "").trim();
      // Default to whichever value is richer / non-empty
      if (!av && bv) init[k] = "b";
      else if (av && !bv) init[k] = "a";
      else init[k] = bv.length > av.length ? "b" : "a";
    }
    return init;
  });

  const nameA =
    pair.entity_type === "contacts"
      ? `${pair.record_a.first_name || ""} ${pair.record_a.last_name || ""}`.trim() || String(pair.record_a.email)
      : String(pair.record_a.name || "Record A");
  const nameB =
    pair.entity_type === "contacts"
      ? `${pair.record_b.first_name || ""} ${pair.record_b.last_name || ""}`.trim() || String(pair.record_b.email)
      : String(pair.record_b.name || "Record B");

  const handleConfirm = () => {
    const mergedValues: Record<string, unknown> = {};
    for (const [k] of fields) {
      mergedValues[k] = choices[k] === "b" ? pair.record_b[k] : pair.record_a[k];
    }
    onMerge(pair, mergedValues, Number(pair.record_a.id), Number(pair.record_b.id));
  };

  return (
    <div className="surface-card overflow-hidden rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 bg-zinc-50/70 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={pair.confidence >= 90 ? "rose" : "amber"}>
            {pair.confidence}% Match
          </Badge>
          <span className="text-xs font-semibold text-zinc-900">
            {pair.reasons.join(" · ")}
          </span>
          <Badge tone="slate">{pair.entity_type === "contacts" ? "Contact" : "Company"}</Badge>
        </div>

        <button
          onClick={handleConfirm}
          disabled={merging}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <GitMerge className="h-3.5 w-3.5" />
          {merging ? "Merging..." : "Merge & Keep Linked Deals"}
        </button>
      </div>

      {/* Side-by-side comparison grid */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-100 text-[11px] font-semibold text-zinc-500">
              <th className="w-32 px-5 py-3">Field</th>
              <th className="w-[38%] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Avatar name={nameA} size="xs" />
                  <span className="font-semibold text-zinc-900">{nameA}</span>
                  <span className="font-mono text-[10px] text-zinc-400">#{String(pair.record_a.id)}</span>
                </div>
              </th>
              <th className="w-[38%] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Avatar name={nameB} size="xs" />
                  <span className="font-semibold text-zinc-900">{nameB}</span>
                  <span className="font-mono text-[10px] text-zinc-400">#{String(pair.record_b.id)}</span>
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {fields.map(([key, label]) => {
              const av = String(pair.record_a[key] ?? "").trim();
              const bv = String(pair.record_b[key] ?? "").trim();
              if (!av && !bv) return null;
              const diff = av !== bv;
              const pickA = choices[key] === "a";
              const pickB = choices[key] === "b";

              return (
                <tr key={key} className={diff ? "bg-amber-50/30" : ""}>
                  <td className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    {label}
                  </td>
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={() => setChoices({ ...choices, [key]: "a" })}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left transition-all ${
                        pickA
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                      }`}
                    >
                      <span className="truncate">{av || <span className="opacity-40">—</span>}</span>
                      {pickA && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  </td>
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={() => setChoices({ ...choices, [key]: "b" })}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left transition-all ${
                        pickB
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                      }`}
                    >
                      <span className="truncate">{bv || <span className="opacity-40">—</span>}</span>
                      {pickB && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DuplicatesView({ onStatsChange, notify, onGoImport }: Props) {
  const [data, setData] = useState<DuplicatesResponse>({ contacts: [], companies: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [mergingPair, setMergingPair] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listDuplicates();
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to scan duplicates", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleMerge = async (
    pair: DuplicatePair,
    fieldValues: Record<string, unknown>,
    primaryId: number,
    secondaryId: number
  ) => {
    setMergingPair(pair.pair_id);
    try {
      const res = await api.mergeDuplicates({
        entity_type: pair.entity_type,
        primary_id: primaryId,
        secondary_id: secondaryId,
        field_values: fieldValues,
      });
      const moved = (res.deals_moved || 0) + (res.contacts_moved || 0);
      notify(
        `Merged ${pair.entity_type === "contacts" ? "contacts" : "companies"} cleanly${
          moved ? ` (${moved} linked record(s) transferred)` : ""
        }.`,
        "success"
      );
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Merge failed", "error");
    } finally {
      setMergingPair(null);
    }
  };

  const allPairs = [...data.contacts, ...data.companies];

  return (
    <div className="mx-auto max-w-[1160px] space-y-5 animate-view-in">
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-950 text-white">
            <GitMerge className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-950">
              Duplicate Merge Studio ({data.total})
            </h2>
            <p className="text-xs text-zinc-500">
              Pick the winning value for each field. All linked Deals &amp; Contacts transfer atomically — zero data loss.
            </p>
          </div>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
        >
          <Sparkles className="h-3.5 w-3.5 text-rose-600" />
          Re-scan CRM
        </button>
      </div>

      {loading ? (
        <div className="surface-card rounded-2xl p-12 text-center text-xs text-zinc-400">
          Scanning CRM for fuzzy duplicates...
        </div>
      ) : allPairs.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Zero duplicates detected"
          description="Your CRM is spotless — no matching phones, domains, or similar contact/company names found."
          action={
            <button
              onClick={onGoImport}
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Import New Spreadsheet
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {allPairs.map((pair) => (
            <PairMergeCard
              key={pair.pair_id}
              pair={pair}
              onMerge={handleMerge}
              merging={mergingPair === pair.pair_id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
