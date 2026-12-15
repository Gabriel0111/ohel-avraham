import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ContactLinkProps {
  href: string;
  icon: LucideIcon;
  /** Primary line shown to the user. */
  label: ReactNode;
  /** Optional secondary line (e.g. floor). */
  subLabel?: string;
  /** Open in a new tab (external destinations like Google Maps). */
  external?: boolean;
  className?: string;
}

/**
 * A minimalist contact/location link row: icon, value, trailing arrow.
 * Shared by the address (Google Maps) and phone rows so both read as the
 * same object. RTL-safe (logical spacing, no hard-coded sides).
 */
export function ContactLink({
  href,
  icon: Icon,
  label,
  subLabel,
  external = false,
  className,
}: ContactLinkProps) {
  return (
    <Link
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        "group -mx-2.5 inline-flex max-w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors",
        "hover:bg-primary/8",
        className,
      )}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0">
        <span
          className={cn(
            "block truncate font-medium text-foreground transition-colors group-hover:text-primary",
          )}
        >
          {label}
        </span>
        {subLabel && (
          <span className="block truncate text-xs text-muted-foreground">
            {subLabel}
          </span>
        )}
      </span>
      <ArrowUpRight
        className={cn(
          "size-3.5 shrink-0 text-muted-foreground/40 transition-colors rtl:-scale-x-100 group-hover:text-primary",
        )}
      />
    </Link>
  );
}

interface MapLinkProps {
  /** The place to search for on Google Maps (address or region). */
  query: string;
  label: string;
  subLabel?: string;
  className?: string;
}

/** Location variant: opens a Google Maps search in a new tab. */
export function MapLink({ query, label, subLabel, className }: MapLinkProps) {
  const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query,
  )}`;

  return (
    <ContactLink
      href={href}
      icon={MapPin}
      label={label}
      subLabel={subLabel}
      external
      className={className}
    />
  );
}
