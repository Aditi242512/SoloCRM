import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { fmtDate, type Client } from "@/lib/clients";
import { Sparkles, Send, Save, Mail } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/outreach")({ component: OutreachPage });

function OutreachPage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [clientId, setClientId] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [generating, setGenerating] = useState(false);

  const clientsQ = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clients")
        .select("*")
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Client[];
    },
  });

  const logsQ = useQuery({
    queryKey: ["outreach-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("outreach_logs")
        .select("*, clients(name, email)")
        .order("generated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const [viewing, setViewing] = useState<any | null>(null);

  const selectedClient = useMemo(
    () => clientsQ.data?.find((c) => c.id === clientId) ?? null,
    [clientsQ.data, clientId],
  );

  const handleGenerate = async () => {
    if (!selectedClient) return;
    setGenerating(true);
    try {
      // Stubbed generation — AI not yet wired up.
      await new Promise((r) => setTimeout(r, 700));
      const c = selectedClient;
      const tagLine = (c.tags ?? []).length ? ` (${(c.tags ?? []).join(", ")})` : "";
      const ctx = c.business ? ` at ${c.business}` : "";
      const lc = c.last_contact ? `It's been a while since we last connected on ${fmtDate(c.last_contact)}.` : `I wanted to reach out and introduce myself properly.`;
      setSubject(`Touching base, ${c.name}`);
      setBody(
        `Hi ${c.name},\n\nHope you're doing well${ctx}.${tagLine}\n\n${lc}\n\n${c.notes ? `Quick note from my side: ${c.notes}\n\n` : ""}Would love to find a time to catch up — let me know what works on your end.\n\nBest,\n[Your Name]`,
      );
      toast.success("Draft generated");
    } finally {
      setGenerating(false);
    }
  };

  const save = useMutation({
    mutationFn: async (status: "generated" | "sent") => {
      if (!user) throw new Error("Not signed in");
      if (!clientId) throw new Error("Select a client");
      if (!subject.trim() || !body.trim()) throw new Error("Subject and body required");
      const now = new Date().toISOString();
      const { error } = await supabase.from("outreach_logs").insert({
        user_id: user.id,
        client_id: clientId,
        subject,
        generated_message: body,
        message_type: "email",
        status,
        sent_at: status === "sent" ? now : null,
      });
      if (error) throw error;
      if (status === "sent") {
        const { error: e2 } = await supabase.from("clients").update({ last_contact: now }).eq("id", clientId);
        if (e2) throw e2;
      }
      return status;
    },
    onSuccess: (status) => {
      toast.success(status === "sent" ? "Marked as sent" : "Draft saved");
      setSubject("");
      setBody("");
      qc.invalidateQueries({ queryKey: ["outreach-all"] });
      qc.invalidateQueries({ queryKey: ["clients"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canGenerate = !!clientId && !generating;
  const canSubmit = !!clientId && !!subject.trim() && !!body.trim() && !save.isPending;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Outreach</h1>
        <p className="text-sm text-muted-foreground">Draft, save, and track personalized client emails</p>
      </header>

      {/* Composer */}
      <section className="glass rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">New Outreach</h2>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Client</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-lg border bg-background/60 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">
                {clientsQ.isLoading ? "Loading clients…" : "Select a client…"}
              </option>
              {(clientsQ.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.business ? ` — ${c.business}` : ""}
                </option>
              ))}
            </select>
            {!clientsQ.isLoading && (clientsQ.data ?? []).length === 0 && (
              <p className="text-xs text-muted-foreground">
                No clients yet. <Link to="/clients" className="text-primary hover:underline">Add one</Link>.
              </p>
            )}
          </div>
          <button
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Sparkles className="h-4 w-4" />
            {generating ? "Generating…" : "Generate Outreach Email"}
          </button>
        </div>

        {selectedClient && (
          <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            Using: <span className="font-medium text-foreground">{selectedClient.name}</span>
            {selectedClient.business && ` · ${selectedClient.business}`}
            {selectedClient.last_contact && ` · last contact ${fmtDate(selectedClient.last_contact)}`}
            {(selectedClient.tags ?? []).length > 0 && ` · ${(selectedClient.tags ?? []).join(", ")}`}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Subject</label>
          <textarea
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            rows={1}
            placeholder="Subject line"
            className="w-full resize-none rounded-lg border bg-background/60 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Email body</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your message, or generate a draft above."
            className="min-h-[240px] w-full rounded-lg border bg-background/60 px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            onClick={() => save.mutate("generated")}
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 rounded-lg border bg-background/60 px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" /> Save Draft
          </button>
          <button
            onClick={() => save.mutate("sent")}
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4" /> Send Email
          </button>
        </div>
      </section>

      {/* History */}
      <section className="glass rounded-2xl overflow-hidden">
        <div className="p-5 border-b">
          <h2 className="font-semibold">Outreach History</h2>
          <p className="text-xs text-muted-foreground">All saved drafts and sent emails</p>
        </div>
        {logsQ.isLoading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>
        ) : (logsQ.data ?? []).length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">No outreach yet. Generate your first email above.</div>
        ) : (
          <ul className="divide-y">
            {(logsQ.data ?? []).map((l: any) => (
              <li key={l.id} className="p-5 hover:bg-muted/30 transition-colors">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm truncate">{l.subject || "(no subject)"}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          l.status === "sent"
                            ? "bg-success/15 text-success"
                            : "bg-accent text-accent-foreground"
                        }`}
                      >
                        {l.status === "sent" ? "Sent" : "Generated"}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      {l.clients?.name && (
                        <Link
                          to="/clients/$clientId"
                          params={{ clientId: l.client_id }}
                          className="hover:underline font-medium text-foreground"
                        >
                          {l.clients.name}
                        </Link>
                      )}
                      {l.clients?.email && <span>{l.clients.email}</span>}
                      <span>Created: {fmtDate(l.generated_at)}</span>
                      {l.sent_at && <span>Sent: {fmtDate(l.sent_at)}</span>}
                    </div>
                    <p className="mt-2 text-sm whitespace-pre-wrap text-muted-foreground line-clamp-2">
                      {l.generated_message}
                    </p>
                  </div>
                  <button
                    onClick={() => setViewing(l)}
                    className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent shrink-0"
                  >
                    View
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {viewing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4"
          onClick={() => setViewing(null)}
        >
          <div
            className="glass w-full max-w-2xl rounded-2xl border border-border/60 shadow-xl bg-card/95 max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b">
              <div className="min-w-0">
                <h3 className="font-semibold truncate">{viewing.subject || "(no subject)"}</h3>
                <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3">
                  {viewing.clients?.name && <span>{viewing.clients.name}</span>}
                  {viewing.clients?.email && <span>{viewing.clients.email}</span>}
                  <span
                    className={`rounded-full px-2 py-0.5 ${
                      viewing.status === "sent"
                        ? "bg-success/15 text-success"
                        : "bg-accent text-accent-foreground"
                    }`}
                  >
                    {viewing.status === "sent" ? "Sent" : "Generated"}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3">
                  <span>Created: {fmtDate(viewing.generated_at)}</span>
                  {viewing.sent_at && <span>Sent: {fmtDate(viewing.sent_at)}</span>}
                </div>
              </div>
              <button
                onClick={() => setViewing(null)}
                className="rounded-md p-1.5 hover:bg-accent shrink-0"
              >
                ✕
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
                {viewing.generated_message}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
