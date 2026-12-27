import { useEffect, useState } from "react";
import { Building2, Download, Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { Company, DrawerTarget } from "../../types";
import { api } from "../../lib/api";
import { exportRecordsToExcel } from "../../lib/spreadsheet";
import { formatCurrencyTotals } from "../../lib/format";
import { Avatar } from "../../components/Avatar";
import { EmptyState } from "../../components/EmptyState";
import { Modal } from "../../components/Modal";

interface Props {
  onStatsChange: () => Promise<void>;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
  onGoImport: () => void;
  onOpenDrawer: (target: DrawerTarget) => void;
}

const EMPTY_FORM: Partial<Company> = {
  name: "",
  domain: "",
  industry: "",
  size: "",
  phone: "",
  email: "",
  city: "",
  country: "",
  owner: "",
  notes: "",
};

export function CompaniesView({ onStatsChange, notify, onGoImport, onOpenDrawer }: Props) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Company> | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async (q = query) => {
    setLoading(true);
    try {
      const res = await api.listCompanies(q);
      setCompanies(res.companies);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load companies", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => load(query), 180);
    return () => window.clearTimeout(t);
  }, [query]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.id) {
        await api.updateCompany(editing.id, editing);
        notify("Company updated.", "success");
      } else {
        await api.createCompany(editing);
        notify("Company created.", "success");
      }
      setEditing(null);
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (co: Company) => {
    try {
      await api.deleteCompany(co.id);
      notify(`Deleted ${co.name}.`, "info");
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const handleExport = () => {
    exportRecordsToExcel(
      "SheetBridge_Companies.xlsx",
      "Companies",
      companies.map((c) => ({
        name: c.name,
        domain: c.domain,
        industry: c.industry,
        size: c.size,
        phone: c.phone,
        email: c.email,
        city: c.city,
        country: c.country,
        owner: c.owner,
        contacts: c.contact_count,
        deals: c.deal_count,
      }))
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, domain, industry..."
            className="w-full rounded-lg border border-zinc-200/80 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-zinc-900"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            disabled={companies.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            onClick={() => setEditing({ ...EMPTY_FORM })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Company
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-400">
          Loading companies...
        </div>
      ) : companies.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={query ? "No matching companies" : "No companies yet"}
          description="Companies are created automatically when importing Contacts/Deals, or upload a dedicated accounts spreadsheet."
          action={
            !query && (
              <button
                onClick={onGoImport}
                className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Import Companies
              </button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3">Company</th>
                  <th className="px-4 py-3">Industry</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 text-right">Contacts</th>
                  <th className="px-4 py-3 text-right">Deals</th>
                  <th className="px-4 py-3 text-right">Pipeline Value</th>
                  <th className="w-24 px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {companies.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50/70">
                    <td className="px-5 py-3">
                      <button
                        onClick={() => onOpenDrawer({ type: "company", id: c.id })}
                        className="flex items-center gap-2.5 text-left group"
                      >
                        <Avatar name={c.name} size="sm" />
                        <div>
                          <div className="font-semibold text-zinc-900 group-hover:text-rose-600 transition-colors">
                            {c.name}
                          </div>
                          {c.domain && <div className="font-mono text-[10.5px] text-emerald-700">{c.domain}</div>}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-zinc-600">{c.industry || "—"}</td>
                    <td className="px-4 py-3 text-zinc-500">
                      {[c.city, c.country].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-zinc-800 tabular-nums">
                      {c.contact_count}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-zinc-800 tabular-nums">
                      {c.deal_count}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-zinc-950 tabular-nums">
                      {formatCurrencyTotals(c.deal_totals)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setEditing({ ...c })}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-slate-100 hover:text-zinc-800"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title={editing?.id ? "Edit Company" : "Add Company"}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2">
                <span className="mb-1 block font-medium text-zinc-600">Company Name *</span>
                <input
                  required
                  value={editing.name || ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Website / Domain</span>
                <input
                  value={editing.domain || ""}
                  onChange={(e) => setEditing({ ...editing, domain: e.target.value })}
                  placeholder="acme.com"
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Industry</span>
                <input
                  value={editing.industry || ""}
                  onChange={(e) => setEditing({ ...editing, industry: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Size</span>
                <input
                  value={editing.size || ""}
                  onChange={(e) => setEditing({ ...editing, size: e.target.value })}
                  placeholder="50-100"
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Owner</span>
                <input
                  value={editing.owner || ""}
                  onChange={(e) => setEditing({ ...editing, owner: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">City</span>
                <input
                  value={editing.city || ""}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Country</span>
                <input
                  value={editing.country || ""}
                  onChange={(e) => setEditing({ ...editing, country: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Phone</span>
                <input
                  value={editing.phone || ""}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Company Email</span>
                <input
                  type="email"
                  value={editing.email || ""}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label className="col-span-2">
                <span className="mb-1 block font-medium text-zinc-600">Notes</span>
                <textarea
                  rows={2}
                  value={editing.notes || ""}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-zinc-200/80 px-4 py-2 font-medium text-zinc-600 hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-zinc-950 px-4 py-2 font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Company"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
