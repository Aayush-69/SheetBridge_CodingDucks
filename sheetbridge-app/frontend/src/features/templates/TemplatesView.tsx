import { useEffect, useState } from "react";
import { ArrowRight, LayoutTemplate, Trash2 } from "lucide-react";
import type { MappingTemplate } from "../../types";
import { api } from "../../lib/api";
import { entityLabel, formatDateTime } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";

interface Props {
  notify: (text: string, kind?: "success" | "error" | "info") => void;
  onGoImport: () => void;
}

export function TemplatesView({ notify, onGoImport }: Props) {
  const [templates, setTemplates] = useState<MappingTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listTemplates();
      setTemplates(res.templates);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load templates", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (tpl: MappingTemplate) => {
    try {
      await api.deleteTemplate(tpl.id);
      notify(`Deleted template "${tpl.name}".`, "info");
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl rounded-xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-400">
        Loading templates...
      </div>
    );
  }

  if (templates.length === 0) {
    return (
      <div className="mx-auto max-w-6xl">
        <EmptyState
          icon={LayoutTemplate}
          title="No saved mapping templates yet"
          description="Save a column mapping in Step 2 of the Import Wizard so recurring Excel files map instantly next time."
          action={
            <button
              onClick={onGoImport}
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Open Import Wizard
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl grid gap-4 md:grid-cols-2">
      {templates.map((tpl) => {
        const entries = Object.entries(tpl.mapping);
        return (
          <div key={tpl.id} className="rounded-xl border border-zinc-200/80 bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">{tpl.name}</h3>
                <div className="mt-1 flex items-center gap-2">
                  <Badge tone="indigo">{entityLabel(tpl.entity_type)}</Badge>
                  <span className="text-[11px] text-zinc-400">
                    Updated {formatDateTime(tpl.updated_at)}
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleDelete(tpl)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                title="Delete template"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-1.5 rounded-lg border border-zinc-100 bg-zinc-50 p-3">
              {entries.map(([src, dst]) => (
                <div key={src} className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-zinc-800">{src}</span>
                  <ArrowRight className="mx-2 h-3 w-3 shrink-0 text-zinc-400" />
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-900 border border-zinc-200">
                    {dst}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
