import { useEffect, useState } from "react";
import { Briefcase, Building2, Globe, Mail, MapPin, Phone, Users, X } from "lucide-react";
import type { CompanyDetailResponse, ContactDetailResponse, DrawerTarget } from "../types";
import { api } from "../lib/api";
import { contactFullName, formatCurrencyTotals, formatMoney } from "../lib/format";
import { Badge } from "./Badge";

interface Props {
  target: DrawerTarget;
  onClose: () => void;
  onOpenTarget: (next: DrawerTarget) => void;
}

export function RecordDrawer({ target, onClose, onOpenTarget }: Props) {
  const [loading, setLoading] = useState(false);
  const [contactData, setContactData] = useState<ContactDetailResponse | null>(null);
  const [companyData, setCompanyData] = useState<CompanyDetailResponse | null>(null);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target, onClose]);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setLoading(true);
    setContactData(null);
    setCompanyData(null);

    const load = async () => {
      try {
        if (target.type === "contact") {
          const res = await api.getContactDetail(target.id);
          if (active) setContactData(res);
        } else {
          const res = await api.getCompanyDetail(target.id);
          if (active) setCompanyData(res);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [target]);

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-lg flex-col border-l border-zinc-200/80 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-zinc-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900">
              {target.type === "company" ? <Building2 className="h-5 w-5" /> : <Users className="h-5 w-5" />}
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                360° {target.type === "company" ? "Company Profile" : "Contact Profile"}
              </div>
              <h3 className="text-base font-bold text-zinc-950">
                {loading
                  ? "Loading..."
                  : target.type === "company"
                  ? companyData?.company.name
                  : contactData
                  ? contactFullName(contactData.contact)
                  : "Record"}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-slate-100 hover:text-zinc-800"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {loading ? (
            <div className="py-12 text-center text-xs text-zinc-400">Loading linked records...</div>
          ) : target.type === "company" && companyData ? (
            <>
              {/* Company metadata */}
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {companyData.company.industry && <Badge tone="indigo">{companyData.company.industry}</Badge>}
                  {companyData.company.size && <Badge tone="slate">{companyData.company.size} employees</Badge>}
                  {companyData.deal_totals.length > 0 && (
                    <Badge tone="emerald">
                      {formatCurrencyTotals(companyData.deal_totals)}
                    </Badge>
                  )}
                </div>
                {companyData.company.domain && (
                  <div className="flex items-center gap-2 text-zinc-900 font-medium">
                    <Globe className="h-3.5 w-3.5" /> {companyData.company.domain}
                  </div>
                )}
                {companyData.company.email && (
                  <div className="flex items-center gap-2 text-zinc-600">
                    <Mail className="h-3.5 w-3.5 text-zinc-400" /> {companyData.company.email}
                  </div>
                )}
                {companyData.company.phone && (
                  <div className="flex items-center gap-2 text-zinc-600 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-zinc-400" /> {companyData.company.phone}
                  </div>
                )}
                {(companyData.company.city || companyData.company.country) && (
                  <div className="flex items-center gap-2 text-zinc-600">
                    <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                    {[companyData.company.city, companyData.company.country].filter(Boolean).join(", ")}
                  </div>
                )}
              </div>

              {/* Linked Contacts */}
              <section>
                <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
                  <Users className="h-3.5 w-3.5" />
                  Linked Contacts ({companyData.contacts.length})
                </h4>
                {companyData.contacts.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-zinc-200/80 px-4 py-5 text-center text-xs text-zinc-400">
                    No contacts linked yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {companyData.contacts.map((ct) => (
                      <button
                        key={ct.id}
                        onClick={() => onOpenTarget({ type: "contact", id: ct.id })}
                        className="flex w-full items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-zinc-400"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-zinc-950">
                            {contactFullName(ct)}
                          </div>
                          <div className="truncate text-[11px] text-zinc-500">{ct.email}</div>
                        </div>
                        <Badge tone="indigo">{ct.lead_status || "New"}</Badge>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Linked Deals */}
              <section>
                <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
                  <Briefcase className="h-3.5 w-3.5" />
                  Linked Deals ({companyData.deals.length})
                </h4>
                {companyData.deals.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-zinc-200/80 px-4 py-5 text-center text-xs text-zinc-400">
                    No deals linked yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {companyData.deals.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-zinc-950">{d.title}</div>
                          <div className="text-[11px] text-zinc-400">{d.stage}</div>
                        </div>
                        <div className="font-bold text-zinc-900 tabular-nums">
                          {formatMoney(d.value, d.currency)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : target.type === "contact" && contactData ? (
            <>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="indigo">{contactData.contact.lead_status || "New"}</Badge>
                  {contactData.contact.job_title && (
                    <Badge tone="slate">{contactData.contact.job_title}</Badge>
                  )}
                  {contactData.contact.source && (
                    <Badge tone="slate">Source: {contactData.contact.source}</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 text-zinc-800 font-medium">
                  <Mail className="h-3.5 w-3.5 text-zinc-400" /> {contactData.contact.email}
                </div>
                {contactData.contact.phone && (
                  <div className="flex items-center gap-2 text-zinc-600 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-zinc-400" /> {contactData.contact.phone}
                  </div>
                )}
                {(contactData.contact.city || contactData.contact.country) && (
                  <div className="flex items-center gap-2 text-zinc-600">
                    <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                    {[contactData.contact.city, contactData.contact.country].filter(Boolean).join(", ")}
                  </div>
                )}
                {contactData.contact.notes && (
                  <div className="border-t border-zinc-200/80 pt-2.5 text-[11px] leading-relaxed text-zinc-600">
                    {contactData.contact.notes}
                  </div>
                )}
              </div>

              {contactData.company && (
                <section>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Linked Company
                  </h4>
                  <button
                    onClick={() => onOpenTarget({ type: "company", id: contactData.company!.id })}
                    className="flex w-full items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-4 py-3 text-left transition-colors hover:border-zinc-400"
                  >
                    <div>
                      <div className="text-xs font-semibold text-zinc-950">
                        {contactData.company.name}
                      </div>
                      <div className="text-[11px] text-zinc-900">
                        {contactData.company.domain || "View all company contacts →"}
                      </div>
                    </div>
                    <Building2 className="h-4 w-4 text-zinc-400" />
                  </button>
                </section>
              )}

              <section>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
                  <Briefcase className="h-3.5 w-3.5" />
                  Linked Deals ({contactData.deals.length})
                </h4>
                {contactData.deals.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-zinc-200/80 px-4 py-5 text-center text-xs text-zinc-400">
                    No deals linked to this contact yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {contactData.deals.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-zinc-950">{d.title}</div>
                          <div className="text-[11px] text-zinc-400">{d.stage}</div>
                        </div>
                        <div className="font-bold text-zinc-900 tabular-nums">
                          {formatMoney(d.value, d.currency)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-rose-500">Record not found.</div>
          )}
        </div>
      </aside>
    </div>
  );
}
