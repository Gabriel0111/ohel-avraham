import { cn } from "@/lib/utils";

// A calm, unified field list used for revealed profile / contact details
// (admin people dialogs, accepted-request reveals). Icons are muted: they help
// scanning, they don't need a colour each.

export function DetailList({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border divide-y divide-border",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-3.5 py-3">
      <Icon className="size-4 shrink-0 mt-0.5 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
        <div className="text-sm font-medium text-foreground break-words">
          {children}
        </div>
      </div>
    </div>
  );
}
