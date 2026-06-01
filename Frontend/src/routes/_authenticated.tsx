import { createFileRoute, Outlet, Link, useRouterState, useNavigate, Navigate } from "@tanstack/react-router";
import { LayoutDashboard, Users, Mail, BellRing, CalendarDays, Settings as SettingsIcon, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated")({ component: AuthLayout });

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/outreach", label: "Outreach", icon: Mail },
  { to: "/content-calendar", label: "Content Calendar", icon: CalendarDays },
  { to: "/reminders", label: "Reminders", icon: BellRing },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

function AuthLayout() {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });

  if (loading) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;
  if (!user) return <Navigate to="/login" />;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden md:flex w-64 flex-col border-r bg-sidebar/70 backdrop-blur-xl">
        <div className="px-5 py-5"><Logo /></div>
        <nav className="flex-1 px-3 space-y-1">
          {nav.map(({ to, label, icon: Icon }) => {
            const active = path === to || path.startsWith(to + "/");
            return (
              <Link key={to} to={to}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t">
          <div className="px-3 pb-2 text-xs text-muted-foreground truncate">{user.email}</div>
          <button
            onClick={async () => { await signOut(); toast.success("Signed out"); navigate({ to: "/login" }); }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent/60"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 glass border-b px-4 py-3 flex items-center justify-between">
        <Logo />
        <button onClick={async () => { await signOut(); navigate({ to: "/login" }); }} className="text-sm text-muted-foreground">Logout</button>
      </div>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 glass border-t flex justify-around py-2">
        {nav.map(({ to, label, icon: Icon }) => {
          const active = path === to || path.startsWith(to + "/");
          return (
            <Link key={to} to={to} className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] ${active ? "text-primary" : "text-muted-foreground"}`}>
              <Icon className="h-4 w-4" />{label}
            </Link>
          );
        })}
      </nav>

      <main className="flex-1 px-4 md:px-8 pt-20 md:pt-8 pb-24 md:pb-10 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}
