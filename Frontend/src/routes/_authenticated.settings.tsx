import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings")({ component: SettingsPage });

function SettingsPage() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage your account</p>
      </header>

      <section className="glass rounded-2xl p-6 space-y-3">
        <div>
          <div className="text-xs text-muted-foreground">Signed in as</div>
          <div className="font-medium">{user?.email}</div>
        </div>
        <button
          onClick={async () => { await signOut(); toast.success("Signed out"); nav({ to: "/login" }); }}
          className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:opacity-90"
        >
          Sign out
        </button>
      </section>

      <section className="glass rounded-2xl p-6">
        <h2 className="font-semibold">About SoloCRM</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A minimal AI-powered CRM for solo service businesses. Manage clients, track outreach, and let AI draft personalized follow-up emails for you.
        </p>
      </section>
    </div>
  );
}
