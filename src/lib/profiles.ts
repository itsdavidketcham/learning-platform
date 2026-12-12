import { isAvatarId } from "../data/avatars";

export type UserRole = "student" | "tutor" | "admin";

export interface UserProfile {
  display_name: string;
  role: UserRole;
  avatar_id: string | null;
}

export function isUserRole(value: unknown): value is UserRole {
  return value === "student" || value === "tutor" || value === "admin";
}

export function isUserProfile(value: unknown): value is UserProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Record<string, unknown>;
  return typeof profile.display_name === "string" &&
    isUserRole(profile.role) &&
    (profile.avatar_id === null || isAvatarId(profile.avatar_id));
}

export function getMessage(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return "An unexpected error occurred.";
}
