import { useEffect, useState } from "react";
import { Download, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import type { Contact, DrawerTarget } from "../../types";
import { api } from "../../lib/api";
import { exportRecordsToExcel } from "../../lib/spreadsheet";
import { contactFullName } from "../../lib/format";
import { Avatar } from "../../components/Avatar";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";
import { Modal } from "../../components/Modal";

interface Props {
  leadStatuses: string[];
  onStatsChange: () => Promise<void>;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
  onGoImport: () => void;
  onOpenDrawer: (target: DrawerTarget) => void;
}

const EMPTY_FORM: Partial<Contact> = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  job_title: "",
  company_name: "",
  lead_status: "New",
  source: "Manual",
  city: "",
  country: "",
  notes: "",
};

function statusTone(st: string) {
  if (st === "Customer") return "emerald" as const;
  if (st === "Qualified") return "indigo" as const;
  if (st === "Working") return "amber" as const;
  if (st === "Unqualified") return "rose" as const;
  return "slate" as const;
}

export function ContactsView({ leadStatuses, onStatsChange, notify, onGoImport, onOpenDrawer }: Props) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Contact> | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async (q = query) => {
    setLoading(true);
    try {
      const res = await api.listContacts(q);
      setContacts(res.contacts);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load contacts", "error");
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
        await api.updateContact(editing.id, editing);
        notify("Contact updated.", "success");
      } else {
        await api.createContact(editing);
        notify("Contact created.", "success");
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

  const handleDelete = async (c: Contact) => {
    try {
      await api.deleteContact(c.id);
      notify(`Deleted ${contactFullName(c)}.`, "info");
      await load();
      await onStatsChange();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const handleExport = () => {
    exportRecordsToExcel(
      "SheetBridge_Contacts.xlsx",
      "Contacts",
      contacts.map((c) => ({
        first_name: c.first_name,
        last_name: c.last_name,
        email: c.email,
        phone: c.phone,
        job_title: c.job_title,
        company_name: c.company_name,
        lead_status: c.lead_status,
        source: c.source,
        city: c.city,
        country: c.country,
        notes: c.notes,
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
            placeholder="Search name, email, company..."
            className="w-full rounded-lg border border-zinc-200/80 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-zinc-900"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            disabled={contacts.length === 0}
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
            Add Contact
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-400">
          Loading contacts...
        </div>
      ) : contacts.length === 0 ? (
        <EmptyState
          icon={Users}
          title={query ? "No matching contacts" : "No contacts yet"}
          description={
            query
              ? "Try a different search term."
              : "Import an Excel or CSV file of leads/contacts to populate your CRM automatically."
          }
          action={
            !query && (
              <button
                onClick={onGoImport}
                className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Import Excel / CSV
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
                  <th className="px-5 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="w-24 px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50/70">
                    <td className="px-5 py-3">
                      <button
                        onClick={() => onOpenDrawer({ type: "contact", id: c.id })}
                        className="flex items-center gap-2.5 text-left group"
                      >
                        <Avatar name={contactFullName(c)} size="sm" />
                        <div>
                          <div className="font-semibold text-zinc-900 group-hover:text-rose-600 transition-colors">
                            {contactFullName(c)}
                          </div>
                          {c.job_title && <div className="text-[11px] text-zinc-500">{c.job_title}</div>}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-zinc-800">{c.email}</td>
                    <td className="px-4 py-3 text-zinc-600 tabular-nums">{c.phone || "—"}</td>
                    <td className="px-4 py-3 text-zinc-800">{c.company_name || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(c.lead_status)}>{c.lead_status || "New"}</Badge>
                    </td>
                    <td className="px-4 py-3 text-zinc-500">
                      {[c.city, c.country].filter(Boolean).join(", ") || "—"}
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
        title={editing?.id ? "Edit Contact" : "Add Contact"}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className="mb-1 block font-medium text-zinc-600">First Name</span>
                <input
                  value={editing.first_name || ""}
                  onChange={(e) => setEditing({ ...editing, first_name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Last Name</span>
                <input
                  value={editing.last_name || ""}
                  onChange={(e) => setEditing({ ...editing, last_name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label className="col-span-2">
                <span className="mb-1 block font-medium text-zinc-600">Email *</span>
                <input
                  required
                  type="email"
                  value={editing.email || ""}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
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
                <span className="mb-1 block font-medium text-zinc-600">Job Title</span>
                <input
                  value={editing.job_title || ""}
                  onChange={(e) => setEditing({ ...editing, job_title: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Company</span>
                <input
                  value={editing.company_name || ""}
                  onChange={(e) => setEditing({ ...editing, company_name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                />
              </label>
              <label>
                <span className="mb-1 block font-medium text-zinc-600">Lead Status</span>
                <select
                  value={editing.lead_status || "New"}
                  onChange={(e) => setEditing({ ...editing, lead_status: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
                >
                  {editing.lead_status && !leadStatuses.includes(editing.lead_status) && (
                    <option value={editing.lead_status}>{editing.lead_status}</option>
                  )}
                  {leadStatuses.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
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
              <label className="col-span-2">
                <span className="mb-1 block font-medium text-zinc-600">Lead Source</span>
                <input
                  value={editing.source || ""}
                  onChange={(e) => setEditing({ ...editing, source: e.target.value })}
                  placeholder="Excel import, Website, Referral..."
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
                {saving ? "Saving..." : "Save Contact"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
