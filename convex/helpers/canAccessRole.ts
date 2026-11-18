import { RoleType } from "../enums";

const ROLE_HIERARCHY: Record<RoleType, number> = {
  admin: 3,
  user: 1,
  guest: 1,
  host: 1,
  "guest:host": 1,
} as const;

export function canAccess(
  actorRole: RoleType | undefined,
  minRoleRequired?: RoleType,
): boolean {
  if (!minRoleRequired) return true;

  const actorLevel = ROLE_HIERARCHY[actorRole ?? "guest"] ?? 0;
  const targetLevel = ROLE_HIERARCHY[minRoleRequired] ?? 0;

  return actorLevel >= targetLevel;
}

// Admins are always considered verified and never blocked: they bypass every
// verification gate. Dependency-free so the frontend can share it.
export function isVerifiedAccount(
  user: { role?: string | null; isVerified?: boolean | null } | null | undefined,
): boolean {
  return user?.role === "admin" || user?.isVerified === true;
}

export function isBlockedAccount(
  user: { role?: string | null; isBlocked?: boolean | null } | null | undefined,
): boolean {
  return user?.role !== "admin" && user?.isBlocked === true;
}
