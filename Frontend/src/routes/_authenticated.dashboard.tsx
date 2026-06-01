import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Users, BellRing, Mail, Send, ArrowRight } from "lucide-react";
import { fmtDate, isFollowUpNeeded, type Client } from "@/lib/clients";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: Dashboard });

function StatCard({ icon: Icon, label, value, accent }: { icon: any; label: string; value: number | string; accent?: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <div className={`grid h-9 w-9 place-items-center rounded-lg ${accent ?? "bg-accent text-accent-foreground"}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3 text-3xl font-semibold tracking-tight">{value}</div>
    </div>
  );
}

function Dashboard() {
  const clientsQ = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Client[];
    },
  });

  const logsQ = useQuery({
    queryKey: ["logs-recent"],
    queryFn: async () => {
      const { data, error } = await supabase.from("outreach_logs").select("*").order("generated_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const clients = clientsQ.data ?? [];
  const followups = clients.filter((c) => isFollowUpNeeded(c.last_contact));
  const generated = logsQ.data?.length ?? 0;
  const sentRecently = (logsQ.data ?? []).filter((l: any) => l.status === "sent").length;

  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-6">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Your client pipeline at a glance.</p>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Total Clients" value={clients.length} accent="bg-primary/10 text-primary" />
        <StatCard icon={BellRing} label="Follow-Ups Needed" value={followups.length} accent="bg-warning/15 text-warning-foreground" />
        <StatCard icon={Mail} label="Emails Generated" value={generated} accent="bg-accent text-accent-foreground" />
        <StatCard icon={Send} label="Emails Sent" value={sentRecently} accent="bg-success/15 text-success" />
      </div>

      <section className="glass mt-8 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <h2 className="font-semibold">Recent Clients</h2>
            <p className="text-xs text-muted-foreground">Your latest contacts and follow-up status</p>
          </div>
          <Link to="/clients" className="text-sm text-primary hover:underline inline-flex items-center gap-1">View all <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
        {clientsQ.isLoading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>
        ) : clients.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-muted-foreground">No clients yet.</p>
            <Link to="/clients" className="mt-3 inline-flex rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">Add your first client</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground bg-muted/50">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Business</th>
                  <th className="px-5 py-3 hidden md:table-cell">Email</th>
                  <th className="px-5 py-3">Last Contact</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {clients.slice(0, 8).map((c) => {
                  const overdue = isFollowUpNeeded(c.last_contact);
                  return (
                    <tr key={c.id} className="border-t hover:bg-muted/30">
                      <td className="px-5 py-3 font-medium">{c.name}</td>
                      <td className="px-5 py-3 text-muted-foreground">{c.business || "—"}</td>
                      <td className="px-5 py-3 text-muted-foreground hidden md:table-cell">{c.email || "—"}</td>
                      <td className="px-5 py-3 text-muted-foreground">{fmtDate(c.last_contact)}</td>
                      <td className="px-5 py-3">
                        {overdue ? (
                          <span className="inline-flex rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium text-warning-foreground">Follow-Up Needed</span>
                        ) : (
                          <span className="inline-flex rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-medium text-success">On track</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link to="/clients/$clientId" params={{ clientId: c.id }} className="text-primary hover:underline text-sm">Open</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
