export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-primary to-accent text-primary-foreground font-bold shadow-md">
        S
      </div>
      <span className="text-lg font-semibold tracking-tight">SoloCRM</span>
    </div>
  );
}
