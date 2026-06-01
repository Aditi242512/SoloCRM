import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { fmtDate, isFollowUpNeeded, type Client } from "@/lib/clients";
import { generateOutreachEmail } from "@/lib/ai.functions";
import { sendOutreachEmail } from "@/lib/send-email.functions";
import { buildWhatsAppWebUrl, normalizePhoneForWhatsApp } from "@/lib/whatsapp";
import { createSpeechRecognizer, isSpeechRecognitionSupported } from "@/lib/speech-recognition";
import { Plus, Search, Pencil, Trash2, Sparkles, X, Loader2, RefreshCw, Save, Send, MessageCircle, Mic, Square } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/clients")({ component: ClientsPage });

type FormState = {
  id?: string;
  name: string;
  business: string;
  email: string;
  phone: string;
  notes: string;
  tags: string;
  last_contact: string;
};

const empty: FormState = {
  name: "",
  business: "",
  email: "",
  phone: "",
  notes: "",
  tags: "",
  last_contact: "",
};

function ClientsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const generateFn = useServerFn(generateOutreachEmail);
  const sendFn = useServerFn(sendOutreachEmail);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(empty);

  // Follow-up modal state
  const [fuClient, setFuClient] = useState<Client | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [aiInstructions, setAiInstructions] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genSuccess, setGenSuccess] = useState(false);
  const [listening, setListening] = useState(false);
  const [recognizer, setRecognizer] = useState<{ start: () => void; stop: () => void } | null>(null);

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clients")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Client[];
    },
  });

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    if (!s) return clients;
    return clients.filter((c) =>
      [c.name, c.business, c.email, ...(c.tags ?? [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(s),
    );
  }, [clients, q]);

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      if (!form.name.trim()) throw new Error("Name is required");
      const payload = {
        user_id: user.id,
        name: form.name.trim(),
        business: form.business.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        notes: form.notes.trim() || null,
        tags: form.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        last_contact: form.last_contact ? new Date(form.last_contact).toISOString() : null,
      };
      if (form.id) {
        const { error } = await supabase.from("clients").update(payload).eq("id", form.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("clients").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(form.id ? "Client updated" : "Client added");
      setOpen(false);
      setForm(empty);
      qc.invalidateQueries({ queryKey: ["clients"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("clients").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Client deleted");
      qc.invalidateQueries({ queryKey: ["clients"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startEdit = (c: Client) => {
    setForm({
      id: c.id,
      name: c.name,
      business: c.business ?? "",
      email: c.email ?? "",
      phone: c.phone ?? "",
      notes: c.notes ?? "",
      tags: (c.tags ?? []).join(", "),
      last_contact: c.last_contact ? c.last_contact.slice(0, 10) : "",
    });
    setOpen(true);
  };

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

  const openFollowup = (c: Client) => {
    setFuClient(c);
    //callWebhook(c);

     // reset modal state
  setSubject("");
  setBody("");
  setGenError(null);
  setGenSuccess(false);
  };

  const closeFollowup = () => {
    if (generating) return;
    setFuClient(null);
    setSubject("");
    setBody("");
    setAiInstructions("");
    setGenError(null);
    setGenSuccess(false);
    setListening(false);
    setRecognizer(null);
  };

  const openWhatsApp = () => {
    const phone = fuClient?.phone;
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
      if (!user || !fuClient) throw new Error("Not ready");
      if (!subject.trim() || !body.trim()) throw new Error("Subject and body required");
      const { error } = await supabase.from("outreach_logs").insert({
        user_id: user.id,
        client_id: fuClient.id,
        subject,
        generated_message: body,
        message_type: "email",
        status: "generated",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Draft saved");
      qc.invalidateQueries({ queryKey: ["logs", fuClient?.id] });
      closeFollowup();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const send = useMutation({
    mutationFn: async () => {
      if (!user || !fuClient) throw new Error("Not ready");
      if (!subject.trim() || !body.trim()) throw new Error("Subject and body required");
      if (!fuClient.email) throw new Error("Client has no email address");
      await sendFn({
        data: {
          recipientEmail: fuClient.email,
          subject,
          body,
        },
      });
      const now = new Date().toISOString();
      const { error: e1 } = await supabase.from("outreach_logs").insert({
        user_id: user.id,
        client_id: fuClient.id,
        subject,
        generated_message: body,
        message_type: "email",
        status: "sent",
        sent_at: now,
      });
      if (e1) throw e1;
      const { error: e2 } = await supabase.from("clients").update({ last_contact: now }).eq("id", fuClient.id);
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success("Email sent successfully");
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["logs", fuClient?.id] });
      qc.invalidateQueries({ queryKey: ["outreach-all"] });
      closeFollowup();
    },
    onError: (e: Error) => toast.error(e.message || "Failed to send email"),
  });

  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Clients</h1>
          <p className="text-sm text-muted-foreground">{clients.length} total</p>
        </div>
        <button
          onClick={() => {
            setForm(empty);
            setOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow hover:opacity-90"
        >
          <Plus className="h-4 w-4" /> Add client
        </button>
      </header>

      <div className="glass rounded-2xl p-3 mb-4">
        <div className="flex items-center gap-2 px-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, business, email, tag…"
            className="w-full bg-transparent py-2 text-sm outline-none"
          />
        </div>
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">No clients found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground bg-muted/50">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Business</th>
                  <th className="px-5 py-3 hidden md:table-cell">Email</th>
                  <th className="px-5 py-3 hidden lg:table-cell">Tags</th>
                  <th className="px-5 py-3">Last Contact</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const overdue = isFollowUpNeeded(c.last_contact);
                  const isGeneratingThis = generating && fuClient?.id === c.id;
                  return (
                    <tr key={c.id} className="border-t hover:bg-muted/30">
                      <td className="px-5 py-3 font-medium">
                        <Link
                          to="/clients/$clientId"
                          params={{ clientId: c.id }}
                          className="hover:underline"
                        >
                          {c.name}
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{c.business || "—"}</td>
                      <td className="px-5 py-3 text-muted-foreground hidden md:table-cell">
                        {c.email || "—"}
                      </td>
                      <td className="px-5 py-3 hidden lg:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {(c.tags ?? []).map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-accent text-accent-foreground px-2 py-0.5 text-xs"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{fmtDate(c.last_contact)}</td>
                      <td className="px-5 py-3">
                        {overdue ? (
                          <div className="flex flex-col items-start gap-2">
                            <span className="inline-flex rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium text-warning-foreground">
                              Follow-Up Needed
                            </span>
                            <button
                              onClick={() => openFollowup(c)}
                              disabled={isGeneratingThis}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-60"
                            >
                              {isGeneratingThis ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              {isGeneratingThis ? "Generating…" : "Generate Email"}
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-medium text-success">
                            On track
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => startEdit(c)}
                            className="rounded-md p-1.5 hover:bg-accent"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Delete ${c.name}?`)) remove.mutate(c.id);
                            }}
                            className="rounded-md p-1.5 hover:bg-destructive/10 text-destructive"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-foreground/20 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="glass w-full max-w-lg rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold">{form.id ? "Edit client" : "Add client"}</h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name *">
                <input
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label="Business">
                <input
                  className="input"
                  value={form.business}
                  onChange={(e) => setForm({ ...form, business: e.target.value })}
                />
              </Field>
              <Field label="Email">
                <input
                  className="input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field label="Phone">
                <input
                  className="input"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </Field>
              <Field label="Last contact">
                <input
                  className="input"
                  type="date"
                  value={form.last_contact}
                  onChange={(e) => setForm({ ...form, last_contact: e.target.value })}
                />
              </Field>
              <Field label="Tags (comma separated)">
                <input
                  className="input"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="lead, vip"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Notes">
                  <textarea
                    className="input min-h-[90px]"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </Field>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg px-4 py-2 text-sm hover:bg-accent"
              >
                Cancel
              </button>
              <button
                disabled={save.isPending}
                onClick={() => save.mutate()}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                {save.isPending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {fuClient && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4"
          onClick={closeFollowup}
        >
          <div
            className="glass w-full max-w-2xl rounded-2xl border border-border/60 shadow-xl bg-card/95 max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h3 className="font-semibold">Follow-up Email — {fuClient.name}</h3>
              </div>
              <button
                onClick={closeFollowup}
                disabled={generating}
                className="rounded-md p-1.5 hover:bg-accent disabled:opacity-50"
              >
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
                    Add optional instructions before generating the draft.
                    You can type or use voice input.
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
                onClick={() => fuClient && callWebhook(fuClient)}
                disabled={generating}
                className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
                {subject || body ? "Regenerate" : "Generate Draft"}
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={closeFollowup}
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

      <style>{`.input{width:100%;border:1px solid var(--color-border);background:color-mix(in oklab, var(--background) 60%, transparent);border-radius:0.6rem;padding:0.5rem 0.75rem;font-size:.875rem;outline:none}.input:focus{box-shadow:0 0 0 2px var(--color-ring)}`}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
