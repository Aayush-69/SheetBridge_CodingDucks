import { useEffect, useState } from "react";
import { CheckCircle2, Play, Plus, Trash2, Webhook, XCircle, Zap } from "lucide-react";
import type { WebhookConfig, WebhookDelivery } from "../../types";
import { api } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";
import { Modal } from "../../components/Modal";

interface Props {
  notify: (text: string, kind?: "success" | "error" | "info") => void;
}

export function IntegrationsView({ notify }: Props) {
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [autoPush, setAutoPush] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listWebhooks();
      setWebhooks(res.webhooks);
      setDeliveries(res.deliveries);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load webhooks", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createWebhook({
        name: name.trim(),
        url: url.trim(),
        secret: secret.trim(),
        auto_push_on_import: autoPush,
        enabled: true,
      });
      setShowAdd(false);
      setName("");
      setUrl("");
      setSecret("");
      await load();
      notify("Webhook endpoint added.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not create webhook", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (hook: WebhookConfig) => {
    setTestingId(hook.id);
    try {
      const d = await api.testWebhook(hook.id);
      await load();
      notify(
        d.success
          ? `Test delivered (${d.status_code} OK · ${d.latency_ms}ms)`
          : `Test failed (${d.status_code ?? "no response"})`,
        d.success ? "success" : "error"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Test delivery failed", "error");
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleAuto = async (hook: WebhookConfig) => {
    try {
      await api.updateWebhook(hook.id, { auto_push_on_import: !hook.auto_push_on_import });
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  };

  const handleDelete = async (hook: WebhookConfig) => {
    try {
      await api.deleteWebhook(hook.id);
      await load();
      notify(`Deleted "${hook.name}".`, "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const fillEchoUrl = () => {
    setName((prev) => prev || "Live CRM Echo (Demo)");
    setUrl(`${window.location.origin}/api/integrations/webhook-echo`);
    setSecret((prev) => prev || "demo-secret-key");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">Outbound CRM Webhooks</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Push signed JSON (<span className="font-mono">HMAC-SHA256</span>) payloads to HubSpot, Zapier, Make, n8n, Slack, or any HTTP endpoint right after each import.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Webhook
        </button>
      </div>

      {/* Configured Webhooks */}
      {loading ? (
        <div className="rounded-xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-400">
          Loading webhooks...
        </div>
      ) : webhooks.length === 0 ? (
        <EmptyState
          icon={Webhook}
          title="No webhooks configured yet"
          description="Connect Zapier, Make, n8n, Slack, or test with the built-in signed echo endpoint to watch live JSON delivery."
          action={
            <button
              onClick={() => {
                fillEchoUrl();
                setShowAdd(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <Zap className="h-3.5 w-3.5" />
              Quick-Setup Live Demo Webhook
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {webhooks.map((hook) => (
            <div key={hook.id} className="rounded-xl border border-zinc-200/80 bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-semibold text-zinc-950">{hook.name}</h3>
                    {hook.has_secret && <Badge tone="indigo">Signed</Badge>}
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-zinc-500">{hook.url}</div>
                </div>
                <button
                  onClick={() => handleDelete(hook)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete webhook"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
                  <input
                    type="checkbox"
                    checked={hook.auto_push_on_import}
                    onChange={() => handleToggleAuto(hook)}
                    className="rounded border-slate-300 text-zinc-900"
                  />
                  Auto-push on import
                </label>

                <button
                  onClick={() => handleTest(hook)}
                  disabled={testingId === hook.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  {testingId === hook.id ? "Sending..." : "Send Test Payload"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delivery Log */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs">
        <div className="border-b border-zinc-100 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-zinc-950">
            Recent Deliveries ({deliveries.length})
          </h3>
        </div>
        {deliveries.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-zinc-400">
            No webhook deliveries yet. Click &ldquo;Send Test Payload&rdquo; or run an import with auto-push enabled.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Event</th>
                  <th className="px-4 py-2.5">Destination</th>
                  <th className="px-4 py-2.5 text-right">Latency</th>
                  <th className="px-4 py-2.5">Response</th>
                  <th className="px-4 py-2.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.map((d) => (
                  <tr key={d.id} className="hover:bg-zinc-50/60">
                    <td className="px-5 py-3">
                      {d.success ? (
                        <Badge tone="emerald">
                          <CheckCircle2 className="h-3 w-3" /> {d.status_code} OK
                        </Badge>
                      ) : (
                        <Badge tone="rose">
                          <XCircle className="h-3 w-3" /> {d.status_code ?? "ERR"}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-800">{d.event_type}</td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-zinc-600">{d.webhook_name}</td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-600 tabular-nums">
                      {d.latency_ms ?? 0}ms
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-3 font-mono text-[11px] text-zinc-500">
                      {d.response_preview || "—"}
                    </td>
                    <td className="px-4 py-3 text-zinc-400 tabular-nums">
                      {formatDateTime(d.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Webhook Modal */}
      <Modal
        open={showAdd}
        title="Add Outbound Webhook"
        subtitle="Send real signed JSON events automatically whenever Excel data is imported."
        onClose={() => setShowAdd(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <button
            type="button"
            onClick={fillEchoUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 font-semibold text-zinc-900 hover:bg-zinc-200"
          >
            <Zap className="h-3.5 w-3.5" />
            Prefill Built-in Demo Echo Endpoint
          </button>

          <label className="block">
            <span className="mb-1 block font-medium text-zinc-600">Name *</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Zapier / HubSpot Sync"
              className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 outline-none focus:border-zinc-900"
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-medium text-zinc-600">Endpoint URL *</span>
            <input
              required
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://hooks.zapier.com/..."
              className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 font-mono text-[11px] outline-none focus:border-zinc-900"
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-medium text-zinc-600">Signing Secret (optional, HMAC-SHA256)</span>
            <input
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="whsec_..."
              className="w-full rounded-lg border border-zinc-200/80 px-3 py-2 font-mono text-[11px] outline-none focus:border-zinc-900"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 font-medium text-zinc-800">
            <input
              type="checkbox"
              checked={autoPush}
              onChange={(e) => setAutoPush(e.target.checked)}
              className="rounded border-slate-300 text-zinc-900"
            />
            Automatically push every completed import batch
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-zinc-200/80 px-4 py-2 font-medium text-zinc-600 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zinc-950 px-4 py-2 font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Webhook"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
