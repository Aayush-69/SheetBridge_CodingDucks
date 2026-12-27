import { useCallback, useEffect, useRef, useState } from "react";
import { Search, Plus } from "lucide-react";
import type { AppMeta, DrawerTarget, NavTab } from "./types";
import { api } from "./lib/api";
import { Sidebar } from "./components/Sidebar";
import { Modal } from "./components/Modal";
import { Toast, type ToastItem } from "./components/Toast";
import { RecordDrawer } from "./components/RecordDrawer";
import { CommandPalette } from "./components/CommandPalette";
import { DashboardView } from "./features/dashboard/DashboardView";
import { ImportWizard } from "./features/importer/ImportWizard";
import { ContactsView } from "./features/crm/ContactsView";
import { CompaniesView } from "./features/crm/CompaniesView";
import { DealsView } from "./features/crm/DealsView";
import { TemplatesView } from "./features/templates/TemplatesView";
import { HistoryView } from "./features/history/HistoryView";
import { IntegrationsView } from "./features/integrations/IntegrationsView";

const HEADER_META: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Dashboard",
    subtitle: "Live overview of your CRM records, lead pipeline, and import reliability.",
  },
  import: {
    title: "Excel to CRM Import Wizard",
    subtitle: "Upload spreadsheets, map columns visually, clean messy data, and sync safely.",
  },
  contacts: {
    title: "Contacts",
    subtitle: "Email-deduplicated leads and customers synced from your spreadsheets.",
  },
  companies: {
    title: "Companies",
    subtitle: "Accounts linked automatically to your contacts and deals.",
  },
  deals: {
    title: "Deals",
    subtitle: "Pipeline opportunities tracked accurately per currency.",
  },
  templates: {
    title: "Mapping Templates",
    subtitle: "Reusable column mappings for recurring Excel exports.",
  },
  history: {
    title: "Import History",
    subtitle: "Audit every batch, download error CSVs, or roll back any import cleanly.",
  },
  integrations: {
    title: "Webhooks & Live Sync",
    subtitle: "Push signed JSON payloads to Zapier, Make, n8n, Slack, or any CRM endpoint after import.",
  },
};

export default function App() {
  const [meta, setMeta] = useState<AppMeta | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [drawerTarget, setDrawerTarget] = useState<DrawerTarget>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const notify = useCallback((text: string, kind: "success" | "error" | "info" = "info") => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const id = Date.now();
    setToast({ id, kind, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchMeta = useCallback(async () => {
    try {
      const data = await api.getMeta();
      setMeta(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not connect to backend API.");
    }
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const stats = await api.getStats();
      setMeta((prev) => (prev ? { ...prev, stats } : prev));
    } catch {
      // ignore transient refresh failure
    }
  }, []);

  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await api.resetWorkspace();
      setMeta((prev) => (prev ? { ...prev, stats: res.stats } : prev));
      setConfirmResetOpen(false);
      setActiveTab("import");
      notify("Workspace cleared.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Reset failed", "error");
    } finally {
      setResetting(false);
    }
  };

  if (loadError && !meta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Backend Unavailable</h2>
          <p className="mt-2 text-xs text-slate-500">{loadError}</p>
          <button
            onClick={fetchMeta}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!meta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">Loading SheetBridge...</div>
      </div>
    );
  }

  const header = HEADER_META[activeTab];

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        stats={meta.stats}
        onRequestReset={() => setConfirmResetOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-7 py-3.5">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">{header.title}</h1>
            <p className="mt-0.5 text-xs text-slate-500">{header.subtitle}</p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Quick search...</span>
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                Ctrl K
              </kbd>
            </button>
            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Synced
            </div>
            {activeTab !== "import" && (
              <button
                onClick={() => setActiveTab("import")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                New Import
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-7 py-6">
          {activeTab === "dashboard" && (
            <DashboardView
              onNavigate={setActiveTab}
              onOpenDrawer={setDrawerTarget}
              notify={notify}
            />
          )}

          {activeTab === "import" && (
            <ImportWizard
              meta={meta}
              onStatsChange={refreshStats}
              onGoToTab={setActiveTab}
              notify={notify}
            />
          )}

          {activeTab === "contacts" && (
            <ContactsView
              leadStatuses={meta.lead_statuses}
              onStatsChange={refreshStats}
              notify={notify}
              onGoImport={() => setActiveTab("import")}
              onOpenDrawer={setDrawerTarget}
            />
          )}

          {activeTab === "companies" && (
            <CompaniesView
              onStatsChange={refreshStats}
              notify={notify}
              onGoImport={() => setActiveTab("import")}
              onOpenDrawer={setDrawerTarget}
            />
          )}

          {activeTab === "deals" && (
            <DealsView
              stages={meta.deal_stages}
              currencies={meta.currencies}
              onStatsChange={refreshStats}
              notify={notify}
              onGoImport={() => setActiveTab("import")}
            />
          )}

          {activeTab === "templates" && (
            <TemplatesView notify={notify} onGoImport={() => setActiveTab("import")} />
          )}

          {activeTab === "history" && (
            <HistoryView
              onStatsChange={refreshStats}
              notify={notify}
              onGoImport={() => setActiveTab("import")}
            />
          )}

          {activeTab === "integrations" && <IntegrationsView notify={notify} />}
        </main>
      </div>

      <Modal
        open={confirmResetOpen}
        title="Clear Workspace Data?"
        subtitle="This permanently deletes all imported contacts, companies, deals, templates, and import history."
        onClose={() => setConfirmResetOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={() => setConfirmResetOpen(false)}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirmReset}
            disabled={resetting}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {resetting ? "Clearing..." : "Clear All Data"}
          </button>
        </div>
      </Modal>

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <RecordDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        onOpenTarget={setDrawerTarget}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setActiveTab}
        onOpenDrawer={setDrawerTarget}
      />
    </div>
  );
}
