import { formatPhone } from "@/lib/format-phone";
import { cn } from "@/lib/utils";

/**
 * A formatted phone number, always laid out left-to-right. Without the
 * isolation, Hebrew (RTL) text reorders "+972 50 123 4567" into
 * "4567 123 50 972+".
 */
export function PhoneNumber({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  return (
    <bdi dir="ltr" className={cn("tabular-nums", className)}>
      {formatPhone(value)}
    </bdi>
  );
}

/** Tap-to-call link around a {@link PhoneNumber}. */
export function PhoneLink({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  return (
    <a
      href={`tel:${value.replace(/[^\d+]/g, "")}`}
      className={cn("transition-colors hover:text-primary", className)}
    >
      <PhoneNumber value={value} />
    </a>
  );
}
