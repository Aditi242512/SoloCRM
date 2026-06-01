import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  contentPreview,
  fmtScheduledDate,
  parseScheduledDate,
  type ContentCalendarRow,
} from "@/lib/content-calendar";
import { generateContentCalendar } from "@/lib/content-calendar.functions";
import {
  CalendarDays,
  Copy,
  Loader2,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/content-calendar")({
  component: ContentCalendarPage,
});

const PLATFORM_FILTERS = [
  { value: "all", label: "All" },
  { value: "instagram", label: "Instagram" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "blog", label: "Blog" },
] as const;

const STATUS_OPTIONS = ["draft", "scheduled", "published"] as const;

type PlatformFilter = (typeof PLATFORM_FILTERS)[number]["value"];

type EditForm = {
  title: string;
  content: string;
  platform: string;
  scheduled_date: string;
  status: string;
};

function toDateInputValue(scheduled_date: string | null): string {
  if (!scheduled_date) return "";
  return scheduled_date.slice(0, 10);
}

function ContentCalendarPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const generateFn = useServerFn(generateContentCalendar);

  const [business, setBusiness] = useState("");
  const [industry, setIndustry] = useState("");
  const [audience, setAudience] = useState("");
  const [goal, setGoal] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genSuccess, setGenSuccess] = useState(false);
  const [viewing, setViewing] = useState<ContentCalendarRow | null>(null);
  const [editing, setEditing] = useState<ContentCalendarRow | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");

  const itemsQ = useQuery({
    queryKey: ["content-calendar"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("content_calendar")
        .select("*")
        .order("scheduled_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ContentCalendarRow[];
    },
  });

  const filteredItems = useMemo(() => {
    const items = itemsQ.data ?? [];
    const q = search.toLowerCase().trim();

    return items.filter((item) => {
      if (platformFilter !== "all") {
        const p = item.platform.toLowerCase();
        if (platformFilter === "instagram" && !p.includes("instagram")) return false;
        if (platformFilter === "linkedin" && !p.includes("linkedin")) return false;
        if (platformFilter === "blog" && !p.includes("blog")) return false;
      }

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.platform.toLowerCase().includes(q)
      );
    });
  }, [itemsQ.data, search, platformFilter]);

  const generateAndSave = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not signed in");
      if (!business.trim() || !industry.trim() || !audience.trim() || !goal.trim()) {
        throw new Error("All fields are required");
      }

      const { items } = await generateFn({
        data: {
          business: business.trim(),
          industry: industry.trim(),
          audience: audience.trim(),
          goal: goal.trim(),
        },
      });

      const rows = items.map((item) => ({
        user_id: user.id,
        platform: item.platform.trim(),
        title: item.title.trim(),
        content: item.content.trim(),
        scheduled_date: parseScheduledDate(item.date),
      }));

      const { error } = await supabase.from("content_calendar").insert(rows);
      if (error) throw error;
      return items.length;
    },
    onSuccess: (count) => {
      setGenSuccess(true);
      setGenError(null);
      toast.success(`Saved ${count} content ${count === 1 ? "item" : "items"}`);
      qc.invalidateQueries({ queryKey: ["content-calendar"] });
    },
    onError: (e: Error) => {
      setGenError(e.message);
      setGenSuccess(false);
      toast.error(e.message);
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("content_calendar").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Content deleted");
      qc.invalidateQueries({ queryKey: ["content-calendar"] });
      if (viewing) setViewing(null);
      if (editing) closeEdit();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const update = useMutation({
    mutationFn: async ({ id, form }: { id: string; form: EditForm }) => {
      if (!form.title.trim()) throw new Error("Title is required");
      if (!form.content.trim()) throw new Error("Content is required");
      const { error } = await supabase
        .from("content_calendar")
        .update({
          title: form.title.trim(),
          content: form.content.trim(),
          platform: form.platform.trim(),
          scheduled_date: form.scheduled_date
            ? parseScheduledDate(form.scheduled_date)
            : null,
          status: form.status.trim() || "draft",
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Content updated");
      qc.invalidateQueries({ queryKey: ["content-calendar"] });
      closeEdit();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleGenerate = async () => {
    setGenerating(true);
    setGenError(null);
    setGenSuccess(false);
    try {
      await generateAndSave.mutateAsync();
    } catch {
      // errors handled in mutation
    } finally {
      setGenerating(false);
    }
  };

  const copyContent = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  };

  const handleDelete = (item: ContentCalendarRow) => {
    const label = item.title.trim() || "this post";
    if (!confirm(`Delete "${label}"? This cannot be undone.`)) return;
    remove.mutate(item.id);
  };

  const openEdit = (item: ContentCalendarRow) => {
    setEditing(item);
    setEditForm({
      title: item.title,
      content: item.content,
      platform: item.platform,
      scheduled_date: toDateInputValue(item.scheduled_date),
      status: item.status || "draft",
    });
    setViewing(null);
  };

  const closeEdit = () => {
    setEditing(null);
    setEditForm(null);
  };

  const formValid =
    business.trim() && industry.trim() && audience.trim() && goal.trim();
  const busy = generating || generateAndSave.isPending;
  const totalCount = (itemsQ.data ?? []).length;
  const filteredCount = filteredItems.length;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Content Calendar</h1>
        <p className="text-sm text-muted-foreground">
          Generate and manage your 7-day social content plan
        </p>
      </header>

      <section className="glass rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">New calendar</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business">
            <input
              value={business}
              onChange={(e) => setBusiness(e.target.value)}
              placeholder="Your business name"
              className={inputCls}
              disabled={busy}
            />
          </Field>
          <Field label="Industry">
            <input
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. Consulting, Coaching"
              className={inputCls}
              disabled={busy}
            />
          </Field>
          <Field label="Target audience">
            <input
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="Who you're creating content for"
              className={inputCls}
              disabled={busy}
            />
          </Field>
          <Field label="Goal">
            <input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="What you want to achieve this week"
              className={inputCls}
              disabled={busy}
            />
          </Field>
        </div>

        {genError && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {genError}
          </div>
        )}

        {genSuccess && !busy && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
            Content calendar generated and saved. View your posts below.
          </div>
        )}

        <div className="flex justify-end">
          <button
            onClick={handleGenerate}
            disabled={!formValid || busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {busy ? "Generating…" : "Generate 7-Day Content Calendar"}
          </button>
        </div>
      </section>

      <section className="glass rounded-2xl overflow-hidden">
        <div className="p-5 border-b space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Content library</h2>
              <p className="text-xs text-muted-foreground">
                {totalCount === 0
                  ? "Scheduled posts from your calendars"
                  : filteredCount === totalCount
                    ? `${totalCount} item${totalCount === 1 ? "" : "s"}`
                    : `Showing ${filteredCount} of ${totalCount}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-muted-foreground sr-only">Platform</label>
              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value as PlatformFilter)}
                className="rounded-lg border bg-background/60 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              >
                {PLATFORM_FILTERS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border bg-background/40 px-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, content, or platform…"
              className="w-full bg-transparent py-2 text-sm outline-none"
            />
          </div>
        </div>

        {itemsQ.isLoading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading…
          </div>
        ) : itemsQ.isError ? (
          <div className="p-10 text-center text-sm text-destructive">
            {(itemsQ.error as Error).message || "Failed to load content"}
          </div>
        ) : totalCount === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No content yet. Fill in the form above and generate your first calendar.
          </div>
        ) : filteredCount === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No content matches your search or filter.
          </div>
        ) : (
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border bg-background/60 p-4 flex flex-col gap-3 hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {fmtScheduledDate(item.scheduled_date)}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <div>
                  <p className="text-xs font-medium text-primary uppercase tracking-wide">
                    {item.platform || "—"}
                  </p>
                  <h3 className="mt-1 font-semibold text-sm leading-snug line-clamp-2">
                    {item.title || "(untitled)"}
                  </h3>
                </div>
                <p className="text-sm text-muted-foreground line-clamp-3 flex-1">
                  {contentPreview(item.content)}
                </p>
                <div className="flex flex-wrap items-center gap-1 border-t pt-3">
                  <button
                    onClick={() => setViewing(item)}
                    className="rounded-md px-2 py-1.5 text-xs font-medium text-primary hover:bg-accent"
                  >
                    View
                  </button>
                  <button
                    onClick={() => openEdit(item)}
                    className="rounded-md p-1.5 hover:bg-accent"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => copyContent(item.content)}
                    className="rounded-md p-1.5 hover:bg-accent"
                    title="Copy content"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(item)}
                    disabled={remove.isPending}
                    className="rounded-md p-1.5 hover:bg-destructive/10 text-destructive disabled:opacity-50"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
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
                <p className="text-xs text-muted-foreground">
                  {fmtScheduledDate(viewing.scheduled_date)}
                </p>
                <h3 className="font-semibold truncate">{viewing.title}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-primary font-medium">{viewing.platform}</span>
                  <StatusBadge status={viewing.status} />
                </div>
              </div>
              <button
                onClick={() => setViewing(null)}
                className="rounded-md p-1.5 hover:bg-accent shrink-0"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
                {viewing.content}
              </pre>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 p-5 border-t bg-background/40">
              <button
                onClick={() => copyContent(viewing.content)}
                className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                <Copy className="h-4 w-4" />
                Copy
              </button>
              <button
                onClick={() => openEdit(viewing)}
                className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </button>
              <button
                onClick={() => handleDelete(viewing)}
                disabled={remove.isPending}
                className="inline-flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/20 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {editing && editForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4"
          onClick={closeEdit}
        >
          <div
            className="glass w-full max-w-2xl rounded-2xl border border-border/60 shadow-xl bg-card/95 max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b">
              <h3 className="font-semibold">Edit content</h3>
              <button
                onClick={closeEdit}
                disabled={update.isPending}
                className="rounded-md p-1.5 hover:bg-accent disabled:opacity-50"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <Field label="Title">
                <input
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Platform">
                  <input
                    value={editForm.platform}
                    onChange={(e) => setEditForm({ ...editForm, platform: e.target.value })}
                    placeholder="Instagram, LinkedIn, Blog…"
                    className={inputCls}
                  />
                </Field>
                <Field label="Scheduled date">
                  <input
                    type="date"
                    value={editForm.scheduled_date}
                    onChange={(e) =>
                      setEditForm({ ...editForm, scheduled_date: e.target.value })
                    }
                    className={inputCls}
                  />
                </Field>
              </div>
              <Field label="Status">
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className={inputCls}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Content">
                <textarea
                  value={editForm.content}
                  onChange={(e) => setEditForm({ ...editForm, content: e.target.value })}
                  className={`${inputCls} min-h-[220px]`}
                />
              </Field>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 p-5 border-t bg-background/40">
              <button
                onClick={closeEdit}
                disabled={update.isPending}
                className="rounded-lg border bg-background px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={() => update.mutate({ id: editing.id, form: editForm })}
                disabled={update.isPending}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                {update.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Save changes"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border bg-background/60 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const cls =
    normalized === "published" || normalized === "sent"
      ? "bg-success/15 text-success"
      : normalized === "draft"
        ? "bg-accent text-accent-foreground"
        : "bg-primary/10 text-primary";
  const label =
    normalized === "draft"
      ? "Draft"
      : normalized === "scheduled"
        ? "Scheduled"
        : normalized === "published"
          ? "Published"
          : status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium shrink-0 ${cls}`}>
      {label}
    </span>
  );
}
