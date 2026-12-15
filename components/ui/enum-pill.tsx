import { cn } from "@/lib/utils";

export type PillColor =
  | "sky"
  | "violet"
  | "blue"
  | "pink"
  | "slate"
  | "green"
  | "amber"
  | "red"
  | "teal";

// Colour carries meaning only. Descriptive traits (sector, origin, kashrout,
// gender, language) share one neutral style: they inform, they never rank.
// Semantic colours map onto theme tokens: `green` = success, `amber` =
// warning, `red` = destructive, `sky` = primary (host), `teal` = guest.
const NEUTRAL = "bg-muted text-foreground/80 border-border";

const PILL_COLORS: Record<PillColor, string> = {
  sky: "bg-primary/10 text-primary border-primary/15",
  teal: "bg-guest/10 text-guest border-guest/20",
  green: "bg-success/10 text-success border-success/20",
  amber: "bg-warning/10 text-warning border-warning/20",
  red: "bg-destructive/10 text-destructive border-destructive/20",
  slate: NEUTRAL,
  violet: NEUTRAL,
  blue: NEUTRAL,
  pink: NEUTRAL,
};

export function EnumPill({
  color,
  icon: Icon,
  className,
  children,
}: {
  color: PillColor;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap",
        PILL_COLORS[color],
        className,
      )}
    >
      {Icon && <Icon className="size-3" />}
      {children}
    </span>
  );
}

/** Gender is a descriptive trait like the others: neutral. */
export function genderColor(_gender: string): PillColor {
  return "slate";
}
