import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate, daysSince, isFollowUpNeeded, type Client } from "@/lib/clients";
import { BellRing } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reminders")({ component: RemindersPage });

function RemindersPage() {
  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data as Client[];
    },
  });

  const overdue = clients
    .filter((c) => isFollowUpNeeded(c.last_contact))
    .sort((a, b) => (daysSince(b.last_contact) ?? 9999) - (daysSince(a.last_contact) ?? 9999));

  const upcoming = clients
    .filter((c) => {
      const d = daysSince(c.last_contact);
      return d !== null && d >= 10 && d <= 14;
    });

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Reminders</h1>
        <p className="text-sm text-muted-foreground">Stay on top of follow-ups</p>
      </header>

      <Section title="Overdue follow-ups" count={overdue.length} loading={isLoading}>
        {overdue.length === 0 ? (
          <Empty>You're all caught up 🎉</Empty>
        ) : (
          <ul className="divide-y">
            {overdue.map((c) => (
              <Item key={c.id} c={c} highlight />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Upcoming (within 4 days)" count={upcoming.length} loading={isLoading}>
        {upcoming.length === 0 ? (
          <Empty>No upcoming reminders.</Empty>
        ) : (
          <ul className="divide-y">{upcoming.map((c) => <Item key={c.id} c={c} />)}</ul>
        )}
      </Section>
    </div>
  );
}

function Section({ title, count, loading, children }: { title: string; count: number; loading: boolean; children: React.ReactNode }) {
  return (
    <section className="glass rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b">
        <h2 className="font-semibold inline-flex items-center gap-2"><BellRing className="h-4 w-4" /> {title}</h2>
        <span className="text-xs text-muted-foreground">{count}</span>
      </div>
      {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> : children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="p-8 text-center text-sm text-muted-foreground">{children}</div>;
}

function Item({ c, highlight }: { c: Client; highlight?: boolean }) {
  const ds = daysSince(c.last_contact);
  return (
    <li className="flex items-center justify-between p-4">
      <div>
        <Link to="/clients/$clientId" params={{ clientId: c.id }} className="font-medium hover:underline">{c.name}</Link>
        <div className="text-xs text-muted-foreground">{c.business || "—"} · Last contact {fmtDate(c.last_contact)} {ds !== null && `· ${ds}d ago`}</div>
      </div>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${highlight ? "bg-warning/15 text-warning-foreground" : "bg-accent text-accent-foreground"}`}>
        {highlight ? "Overdue" : "Soon"}
      </span>
    </li>
  );
}
