import type { UserOut } from "@/types/auth";

export function isVerified(user: UserOut | null): boolean {
  return (
    user?.verification_level === "basic" ||
    user?.verification_level === "fully_verified"
  );
}
