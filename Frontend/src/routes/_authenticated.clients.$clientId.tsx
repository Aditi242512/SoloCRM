import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { fmtDate, isFollowUpNeeded, daysSince, type Client } from "@/lib/clients";
import { generateOutreachEmail } from "@/lib/ai.functions";
import { sendOutreachEmail } from "@/lib/send-email.functions";
import { buildWhatsAppWebUrl, normalizePhoneForWhatsApp } from "@/lib/whatsapp";
import { createSpeechRecognizer, isSpeechRecognitionSupported } from "@/lib/speech-recognition";
import { ArrowLeft, Sparkles, Send, RefreshCw, Save, AlertCircle, X, Loader2, MessageCircle, Mic, Square } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/clients/$clientId")({ component: ClientDetail });

function ClientDetail() {
  const { clientId } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const generateFn = useServerFn(generateOutreachEmail);
  const sendFn = useServerFn(sendOutreachEmail);

  const [modalOpen, setModalOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [aiInstructions, setAiInstructions] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genSuccess, setGenSuccess] = useState(false);
  const [listening, setListening] = useState(false);
  const [recognizer, setRecognizer] = useState<{ start: () => void; stop: () => void } | null>(null);

  const clientQ = useQuery({
    queryKey: ["client", clientId],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*").eq("id", clientId).single();
      if (error) throw error;
      return data as Client;
    },
  });

  const logsQ = useQuery({
    queryKey: ["logs", clientId],
    queryFn: async () => {
      const { data, error } = await supabase.from("outreach_logs").select("*").eq("client_id", clientId).order("generated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const callWebhook = async (c: Client) => {
    setGenerating(true);
    setGenError(null);
    setGenSuccess(false);
    setSubject("");
    setBody("");
    try {
      const result = await generateFn({
        data: {
          clientName: c.name,
          business: c.business ?? null,
          notes: c.notes ?? null,
          tags: c.tags ?? [],
          lastContact: c.last_contact ?? null,
          instructions: aiInstructions.trim() || null,
        },
      });
      setSubject(result.subject || "");
      setBody(result.body || "");
      setGenSuccess(true);
    } catch (e: any) {
      setGenError(e?.message || "Failed to generate email");
    } finally {
      setGenerating(false);
    }
  };

  const onOpenGenerate = () => {
    if (!clientQ.data) return;
    setModalOpen(true);
    callWebhook(clientQ.data);
  };

  const onClose = () => {
    if (generating) return;
    setModalOpen(false);
    setSubject(""); setBody(""); setGenError(null); setGenSuccess(false);
    setAiInstructions("");
    setListening(false);
    setRecognizer(null);
  };

  const openWhatsApp = () => {
    const phone = clientQ.data?.phone;
    if (!phone?.trim() || !normalizePhoneForWhatsApp(phone)) {
      toast.error("Add client phone number to use WhatsApp");
      return;
    }
    if (!body.trim()) return;
    const url = buildWhatsAppWebUrl(phone, body);
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const startDictation = () => {
    if (!isSpeechRecognitionSupported()) {
      toast.error("Speech recognition is not supported in this browser");
      return;
    }
    try {
      const r = createSpeechRecognizer({
        onText: (text) => {
          setAiInstructions((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
        },
        onError: (err) => {
          toast.error(err.message);
          setListening(false);
        },
        onEnd: () => setListening(false),
      });
      setRecognizer(r);
      setListening(true);
      r.start();
    } catch (e: any) {
      toast.error(e?.message || "Speech recognition failed to start");
      setListening(false);
    }
  };

  const stopDictation = () => {
    try {
      recognizer?.stop();
    } finally {
      setListening(false);
    }
  };

  const saveDraft = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not signed in");
      if (!subject.trim() || !body.trim()) throw new Error("Subject and body required");
      const { error } = await supabase.from("outreach_logs").insert({
        user_id: user.id,
        client_id: clientId,
        subject,
        generated_message: body,
        message_type: "email",
        status: "generated",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Draft saved");
      qc.invalidateQueries({ queryKey: ["logs", clientId] });
      setModalOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const send = useMutation({
    mutationFn: async () => {
      if (!user || !clientQ.data) throw new Error("Not ready");
      if (!subject.trim() || !body.trim()) throw new Error("Subject and body required");
      if (!clientQ.data.email) throw new Error("Client has no email address");
      await sendFn({
        data: {
          recipientEmail: clientQ.data.email,
          subject,
          body,
        },
      });
      const now = new Date().toISOString();
      const { error: e1 } = await supabase.from("outreach_logs").insert({
        user_id: user.id,
        client_id: clientId,
        subject,
        generated_message: body,
        message_type: "email",
        status: "sent",
        sent_at: now,
      });
      if (e1) throw e1;
      const { error: e2 } = await supabase.from("clients").update({ last_contact: now }).eq("id", clientId);
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success("Email sent successfully");
      setModalOpen(false);
      setSubject(""); setBody("");
      qc.invalidateQueries({ queryKey: ["logs", clientId] });
      qc.invalidateQueries({ queryKey: ["client", clientId] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["outreach-all"] });
    },
    onError: (e: Error) => toast.error(e.message || "Failed to send email"),
  });

  if (clientQ.isLoading) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;
  if (clientQ.error || !clientQ.data) return <div className="p-10 text-center text-destructive">Client not found.</div>;

  const c = clientQ.data;
  const overdue = isFollowUpNeeded(c.last_contact);
  const ds = daysSince(c.last_contact);

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/clients" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ArrowLeft className="h-4 w-4" /> Back to clients
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-1 glass rounded-2xl p-6 h-fit">
          <h1 className="text-xl font-semibold tracking-tight">{c.name}</h1>
          {c.business && <p className="text-sm text-muted-foreground">{c.business}</p>}
          <div className="mt-4 space-y-2 text-sm">
            <Row k="Email" v={c.email || "—"} />
            <Row k="Phone" v={c.phone || "—"} />
            <Row k="Last contact" v={`${fmtDate(c.last_contact)}${ds !== null ? ` (${ds}d ago)` : ""}`} />
            <Row k="Status" v={overdue ? "Follow-Up Needed" : "On track"} accent={overdue ? "warning" : "success"} />
          </div>
          {(c.tags ?? []).length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1">
              {(c.tags ?? []).map((t) => (
                <span key={t} className="rounded-full bg-accent text-accent-foreground px-2 py-0.5 text-xs">{t}</span>
              ))}
            </div>
          )}
          {c.notes && (
            <div className="mt-5">
              <div className="text-xs font-medium text-muted-foreground">Notes</div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{c.notes}</p>
            </div>
          )}
        </section>

        <section className="lg:col-span-2 space-y-6">
          {overdue && (
            <div className="glass rounded-2xl p-6 border border-primary/20">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-medium">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Follow-Up Needed
                </span>
                <span className="text-xs text-muted-foreground">
                  {ds !== null ? `${ds} days since last contact` : "No previous contact"}
                </span>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Generate a personalized follow-up email for {c.name.split(" ")[0]}.
              </p>
              <div className="mt-4">
                <button
                  onClick={onOpenGenerate}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  <Sparkles className="h-4 w-4" />
                  Generate Follow-up Email
                </button>
              </div>
            </div>
          )}


          <div className="glass rounded-2xl overflow-hidden">
            <div className="p-5 border-b">
              <h2 className="font-semibold">Recent Outreach</h2>
              <p className="text-xs text-muted-foreground">History of generated drafts and sent emails</p>
            </div>
            {logsQ.isLoading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
            ) : (logsQ.data ?? []).length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No outreach yet.</div>
            ) : (
              <ul className="divide-y">
                {(logsQ.data ?? []).map((l: any) => (
                  <li key={l.id} className="p-5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="font-medium text-sm">{l.subject || "(no subject)"}</div>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${l.status === "sent" ? "bg-success/15 text-success" : "bg-accent text-accent-foreground"}`}>
                        {l.status === "sent" ? "Sent" : "Draft"}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Generated: {fmtDate(l.generated_at)}</span>
                      {l.sent_at && <span>Sent: {fmtDate(l.sent_at)}</span>}
                    </div>
                    <p className="mt-2 text-sm whitespace-pre-wrap text-muted-foreground line-clamp-3">{l.generated_message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4" onClick={onClose}>
          <div
            className="glass w-full max-w-2xl rounded-2xl border border-border/60 shadow-xl bg-card/95 max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h3 className="font-semibold">Follow-up Email — {c.name}</h3>
              </div>
              <button onClick={onClose} disabled={generating} className="rounded-md p-1.5 hover:bg-accent disabled:opacity-50">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {generating && (
                <div className="flex items-center gap-3 rounded-lg bg-accent/40 p-6 text-sm text-muted-foreground justify-center">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Generating personalized email…
                </div>
              )}

              {!generating && genError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                  {genError}
                </div>
              )}

              {!generating && genSuccess && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
                  Email generated. Edit before sending.
                </div>
              )}

              {!generating && (
                <>
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs font-medium text-muted-foreground">AI Instructions</label>
                      <div className="flex items-center gap-2">
                        {listening && <span className="text-[11px] text-primary font-medium">Listening…</span>}
                        <button
                          type="button"
                          onClick={listening ? stopDictation : startDictation}
                          className="inline-flex items-center gap-1.5 rounded-lg border bg-background/60 px-2.5 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-60"
                          disabled={generating}
                          title={listening ? "Stop recording" : "Start dictation"}
                        >
                          {listening ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                          {listening ? "Stop" : "Mic"}
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={aiInstructions}
                      onChange={(e) => setAiInstructions(e.target.value)}
                      placeholder='Example: \"Mention pricing discussion and ask for demo next week\"'
                      className="mt-1 min-h-[90px] w-full rounded-lg border bg-background/60 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                    />
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      This is for your guidance while editing. It does not change generation yet.
                    </p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Subject</label>
                    <input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Subject"
                      className="mt-1 w-full rounded-lg border bg-background/60 px-3 py-2 text-sm font-medium outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Email body</label>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="Email body"
                      className="mt-1 min-h-[260px] w-full rounded-lg border bg-background/60 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-5 border-t bg-background/40">
              <button
                onClick={() => callWebhook(c)}
                disabled={generating}
                className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
                Regenerate
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={onClose}
                  disabled={generating}
                  className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
                >
                  Close
                </button>
                <button
                  onClick={() => saveDraft.mutate()}
                  disabled={generating || saveDraft.isPending || !subject || !body}
                  className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saveDraft.isPending ? "Saving…" : "Save Draft"}
                </button>
                <button
                  onClick={openWhatsApp}
                  disabled={generating || !body.trim()}
                  className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
                >
                  <MessageCircle className="h-4 w-4" />
                  Open in WhatsApp
                </button>
                <button
                  onClick={() => send.mutate()}
                  disabled={generating || send.isPending || !subject || !body}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {send.isPending ? "Sending…" : "Send Email"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: "warning" | "success" }) {
  const cls = accent === "warning" ? "text-primary font-medium" : accent === "success" ? "text-success" : "";
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted-foreground">{k}</span>
      <span className={`text-right ${cls}`}>{v}</span>
    </div>
  );
}
